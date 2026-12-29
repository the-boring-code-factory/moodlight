import { BackendApiService } from '../services/backend-api';
import { still } from './ambience';
import { GROUP_LIMITS, GroupError } from './group';
import { mockGroups } from './mock-groups';
import { unusedCommands } from './mock-defaults';
import { safeParse } from 'valibot';

const setup = () =>
	new BackendApiService({
		...unusedCommands(),
		...mockGroups(['kbd', 'mouse']),
	});

/** The refusal a command rejected with, parsed as the store parses it. */
const refusal = async (run: () => Promise<unknown>) => {
	try {
		await run();
	} catch (thrown) {
		const parsed = safeParse(GroupError, thrown);
		if (parsed.success) return parsed.output;
		throw thrown;
	}
	throw new Error('the command was not refused');
};

describe('mockGroups size limits', () => {
	it('refuses a name past the limit, on create and on rename', async () => {
		const api = setup();
		const long = 'x'.repeat(GROUP_LIMITS.name + 1);

		await expect(
			refusal(() =>
				api.invoke('create_group', {
					name: long,
					members: [],
					ambience: still('#ff0000'),
				}),
			),
		).resolves.toEqual({ kind: 'tooLarge', what: 'name', limit: 100 });

		await expect(
			refusal(() => api.invoke('rename_group', { id: 0, name: long })),
		).resolves.toEqual({ kind: 'tooLarge', what: 'name', limit: 100 });
	});

	it('counts a name in characters, as the backend does', async () => {
		const api = setup();

		// 100 characters, 200 UTF-16 units: accepted.
		await expect(
			api.invoke('rename_group', { id: 0, name: '😀'.repeat(100) }),
		).resolves.toBeNull();
	});

	it('refuses a member list past the limits', async () => {
		const api = setup();
		const crowd = Array.from(
			{ length: GROUP_LIMITS.members + 1 },
			(_, index) => `p${index}`,
		);

		await expect(
			refusal(() => api.invoke('set_group_members', { id: 0, members: crowd })),
		).resolves.toEqual({ kind: 'tooLarge', what: 'members', limit: 256 });

		await expect(
			refusal(() =>
				api.invoke('set_group_members', {
					id: 0,
					members: ['x'.repeat(GROUP_LIMITS.participant + 1)],
				}),
			),
		).resolves.toEqual({ kind: 'tooLarge', what: 'participant', limit: 128 });
	});
});
