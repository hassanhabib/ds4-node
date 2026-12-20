// The process environment the engine reads at start, as primitives: ds4 finds its Metal shader
// sources and its lock file through environment variables. What to set is decided above.
export interface EnvironmentBroker {
  updateVariable(name: string, value: string): Promise<void>;
  selectVariable(name: string): Promise<string | undefined>;
  selectTemporaryDirectory(): Promise<string>;
  selectProcessId(): Promise<number>;
}
