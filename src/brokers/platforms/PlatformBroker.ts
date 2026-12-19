// The machine this package runs on, as primitives: its platform and architecture, where the
// package itself is installed, and whether a file is there. Which addon fits is decided above.
export interface PlatformBroker {
  selectPlatform(): Promise<string>;
  selectArchitecture(): Promise<string>;
  selectPackageDirectory(): Promise<string>;
  selectFileExists(path: string): Promise<boolean>;
}
