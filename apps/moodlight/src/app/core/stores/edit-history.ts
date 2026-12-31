import { computed, Injectable, signal } from '@angular/core';

/**
 * One edit, as the command pattern has it: what it is called, how to take it
 * back, and how to make it again. Applied when it is recorded — the editor
 * has already done it — so a command only ever moves between the two stacks.
 */
export type Command = {
	label: string;
	undo: () => unknown;
	redo: () => unknown;
	/**
	 * Edits of the same kind in quick succession are one: a held arrow key,
	 * a colour dragged across the picker, a name typed letter by letter.
	 */
	merge?: string;
};

type Kept = Command & { at: number };

/** Closer than this, two edits with the same `merge` are one. */
const MERGE_WITHIN_MS = 1_000;
/** As far back as Undo goes. */
const DEPTH = 200;

/**
 * The studio's undo and redo: every edit to the composition and the desk is
 * recorded here as a command, in the order it was made.
 *
 * One history for both, on purpose: picking keys and then moving the
 * keyboard are two steps of one piece of work, and Undo must take them back
 * in that order, whichever store holds each.
 */
@Injectable({ providedIn: 'root' })
export class EditHistory {
	readonly #past = signal<Kept[]>([]);
	readonly #future = signal<Kept[]>([]);
	/** While a command is being undone or redone: what it changes is not new. */
	#replaying = false;

	/** What Undo would take back, if anything. */
	readonly undoLabel = computed(() => this.#past().at(-1)?.label);
	/** What Redo would make again, if anything. */
	readonly redoLabel = computed(() => this.#future().at(-1)?.label);

	/** Records an edit just made. A new edit forgets what was undone. */
	record(command: Command, now = Date.now()): void {
		if (this.#replaying) return;
		const past = this.#past();
		const last = past.at(-1);
		if (
			command.merge !== undefined &&
			last?.merge === command.merge &&
			now - last.at < MERGE_WITHIN_MS
		) {
			// The first undo and the latest redo: one step, start to end.
			const merged: Kept = { ...command, undo: last.undo, at: now };
			this.#past.set([...past.slice(0, -1), merged]);
		} else {
			this.#past.set([...past, { ...command, at: now }].slice(-DEPTH));
		}
		this.#future.set([]);
	}

	async undo(): Promise<string | undefined> {
		const command = this.#past().at(-1);
		if (!command) return undefined;
		this.#past.update((past) => past.slice(0, -1));
		await this.#replay(command.undo);
		this.#future.update((future) => [...future, command]);
		return command.label;
	}

	async redo(): Promise<string | undefined> {
		const command = this.#future().at(-1);
		if (!command) return undefined;
		this.#future.update((future) => future.slice(0, -1));
		await this.#replay(command.redo);
		this.#past.update((past) => [...past, command]);
		return command.label;
	}

	/** Forgets everything: a history only means something within one piece of work. */
	clear(): void {
		this.#past.set([]);
		this.#future.set([]);
	}

	async #replay(step: () => unknown): Promise<void> {
		this.#replaying = true;
		try {
			await step();
		} finally {
			this.#replaying = false;
		}
	}
}
