import type { ChatMessage } from "../../foundations/engines/ChatMessage.js";
import type { ThinkMode } from "../../foundations/engines/ThinkMode.js";

// A conversation to render for a session: the session's context size is known, so only the
// messages, the system message and how much the model may think are the caller's.
export interface ChatPrompt {
  readonly messages: readonly ChatMessage[];
  readonly system?: string;
  readonly thinkMode?: ThinkMode;
}
