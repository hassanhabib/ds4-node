import os from "node:os";

import type { EnvironmentBroker } from "./EnvironmentBroker.js";

// The process environment over node:process and node:os. Assigning process.env sets the
// variable for the whole process, which is where the engine's C code reads it.
export class NodeEnvironmentBroker implements EnvironmentBroker {
  public async updateVariable(name: string, value: string): Promise<void> {
    process.env[name] = value;
  }

  public async selectVariable(name: string): Promise<string | undefined> {
    return process.env[name];
  }

  public async selectTemporaryDirectory(): Promise<string> {
    return os.tmpdir();
  }

  public async selectProcessId(): Promise<number> {
    return process.pid;
  }
}
