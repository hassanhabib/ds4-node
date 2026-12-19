// One turn of a conversation, in the roles ds4's templates render. A tool message carries a
// tool's result back to the model.
export interface ChatMessage {
  readonly role: ChatRole;
  readonly content: string;
}

export type ChatRole = "system" | "user" | "assistant" | "tool";

export const CHAT_ROLES: readonly ChatRole[] = ["system", "user", "assistant", "tool"];
