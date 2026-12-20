import type { ChatMessage } from "./ChatMessage.js";
import type { ThinkMode } from "./ThinkMode.js";

// A conversation to render into the model's prompt tokens, through the model's own chat
// template as ds4 renders it: the think prefix for the mode, the system message, each message,
// and (unless told otherwise) the assistant prefix that invites the model to answer. The context
// size is the session's: ds4 lowers a think mode the context cannot hold.
export interface ChatRender {
  readonly messages: readonly ChatMessage[];
  readonly contextSize: number;
  readonly system?: string;
  readonly thinkMode?: ThinkMode;
  readonly assistantPrefix?: boolean;
}
