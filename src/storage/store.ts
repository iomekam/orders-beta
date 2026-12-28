import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { emptyState, type State } from "./schema.js";

export class StorageError extends Error {}

/**
 * A JSON file holding the whole application state. Every read parses the file,
 * and every transaction writes the file back in one rename, so all changes made
 * inside one transaction (including outbox rows) land together or not at all.
 */
export class Store {
  constructor(
    private readonly file: string,
    private readonly initial: () => State = emptyState,
  ) {}

  read(): State {
    if (!existsSync(this.file)) return this.initial();
    try {
      return { ...emptyState(), ...(JSON.parse(readFileSync(this.file, "utf8")) as Partial<State>) };
    } catch (err) {
      throw new StorageError(`cannot read ${this.file}: ${(err as Error).message}`);
    }
  }

  transaction<T>(fn: (state: State) => T): T {
    const state = this.read();
    const result = fn(state);
    this.write(state);
    return result;
  }

  private write(state: State): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(state));
    renameSync(tmp, this.file);
  }
}
