import { botChannelId } from "./constants.ts";
import { client } from "./client.ts";
import { AttachmentBuilder } from "discord.js";

type MessageInfo = {
    at: number;
    channelId: string;
    messageId: string;
}

type Messages = {
    idx: number // index of last message added
    messages: MessageInfo[];
}

const lastMessageForMember = new Map<string, Messages>();

const MESSAGE_TIME_THRESHOLD = 1500;

const MESSAGE_INFO_SIZE = 32;

const vote_channels = ["747758757395562557", "758293511514226718"];

client.on("messageCreate", async msg => {
    try {
        if (!msg.inGuild() || msg.author.bot || msg.author.system) {
            return;
        }
        if (vote_channels.includes(msg.channelId)) {
            await msg.react("747783377662378004");
            await msg.react("758262252699779073");
        }
        if (msg.member && msg.attachments.size > 0) {
            const lastMessagesStruct = lastMessageForMember.get(msg.member.id);
            if (lastMessagesStruct) {
                const messages = lastMessagesStruct.messages;
                let recentMsgsInOtherChannels: MessageInfo[] = [];
                for (let i = 0; i < MESSAGE_INFO_SIZE; i++) {
                    const message = messages[(lastMessagesStruct.idx - i + MESSAGE_INFO_SIZE) % MESSAGE_INFO_SIZE];
                    if (msg.createdTimestamp - message.at > MESSAGE_TIME_THRESHOLD) {
                        break;
                    }
                    if (msg.channelId !== message.channelId) {
                        recentMsgsInOtherChannels.push(message);
                    }
                }
                if (recentMsgsInOtherChannels.length > 0) {
                    // sent two messages close together in different channels 
                    await msg.member.timeout(60 * 60 * 1000, "Sent two messages with attachments in different channels in a short period of time");
                    for (const m of recentMsgsInOtherChannels) {
                        const channel = await client.channels.fetch(m.channelId);
                        if (channel && channel.isTextBased()) {
                            (await channel.messages.fetch(m.messageId))?.delete();
                        }
                    }
                    const botChannel = await client.channels.fetch(botChannelId);
                    const files = await Promise.all(
                        msg.attachments.map(async (att) => {
                            const res = await fetch(att.url);
                            if (!res.ok) throw new Error(`Failed to download ${att.name}: ${res.status}`);
                            const buffer = Buffer.from(await res.arrayBuffer());

                            return new AttachmentBuilder(buffer, {
                                name: att.name,
                            });
                        })
                    );
                    if (botChannel && botChannel.isSendable()) {
                        await botChannel.send({ content: `<@${msg.author.id}> timed out automatically due to sending message with attachments in different channels too quickly. Attachments were:`, files });
                    }
                    await msg.delete();
                }
                const nextIdx = (lastMessagesStruct.idx + 1) % MESSAGE_INFO_SIZE;
                messages[nextIdx] = {
                    at: msg.createdTimestamp,
                    channelId: msg.channelId,
                    messageId: msg.id
                }
                lastMessagesStruct.idx++;
            } else {
                const msgs: MessageInfo[] = Array(MESSAGE_INFO_SIZE);
                for (let i = 0; i < MESSAGE_INFO_SIZE; i++) {
                    const m = {
                        at: 0,
                        channelId: "",
                        messageId: ""
                    };
                    msgs[i] = m;
                }
                msgs[0] = {
                    at: msg.createdTimestamp,
                    channelId: msg.channelId,
                    messageId: msg.id
                };
                lastMessageForMember.set(msg.member.id, { idx: 0, messages: msgs });
            }
        }
    } catch (e) {
        console.error(e);
    }
});
