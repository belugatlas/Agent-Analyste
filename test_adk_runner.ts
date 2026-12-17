import "dotenv/config";
import { InMemoryRunner } from "@google/adk";
import { offshoreAgent } from "./server/lib/adkAgent.ts";

async function main() {
    const runner = new InMemoryRunner({ agent: offshoreAgent });
    console.log("Starting runner...");
    const stream = runner.runEphemeral({
        userId: 'user1',
        newMessage: { parts: [{ text: "Hello, who are you and what can you do?" }] }
    });

    for await (const event of stream) {
        console.log("EVENT:", JSON.stringify(event, null, 2));
    }
}
main().catch(console.error);
