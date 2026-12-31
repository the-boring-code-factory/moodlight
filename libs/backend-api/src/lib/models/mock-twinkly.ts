import type { CapabilityResponse } from './capability';
import type { ParticipantId } from './group';
import type { Mock } from './mock';

/** A zone of an Alienware machine, as the mock is given it. */
export type MockZone = { id: string; label: string };

/**
 * A shelf of Twinklys — and WiZ bulbs, and Alienware machines — in memory,
 * for the browser path.
 *
 * `run_capability` writes as well as reads, so a fixed answer cannot say "set
 * a colour, then see it" — the same reason `mockGroups` exists. Each strip
 * keeps the two things the real one would: whether it is lit, and its stored
 * static colour.
 *
 * It starts lit, because a real strip usually is — it was plugged in and has
 * been playing something ever since — and a panel first seen in its off state
 * would hide the livelier half of what it has to show.
 *
 * `zoned` adds Alienware machines, by participant: the same shelf entry plus
 * a colour per zone. They start lit and white, as the backend assumes before
 * its first write — a controller cannot be read back.
 */
export function mockTwinkly(
	strips: ParticipantId[],
	firstColour = '#ff2d95',
	zoned: Record<ParticipantId, readonly MockZone[]> = {},
): Pick<Mock, 'run_capability'> {
	type Shelf = {
		on: boolean;
		color: string;
		zones?: { id: string; label: string; color: string }[];
	};
	const lighting = new Map<ParticipantId, Shelf>([
		...strips.map((participant): [ParticipantId, Shelf] => [
			participant,
			{ on: true, color: firstColour },
		]),
		...Object.entries(zoned).map(
			([participant, zones]): [ParticipantId, Shelf] => [
				participant,
				{
					on: true,
					color: '#ffffff',
					zones: zones.map((zone) => ({ ...zone, color: '#ffffff' })),
				},
			],
		),
	]);

	return {
		run_capability: ({ participant, request }): CapabilityResponse => {
			const strip = lighting.get(participant);
			if (!strip) {
				// The refusal the backend serialises — `BackendError` crosses the
				// IPC externally tagged. Thrown as that object, not as an
				// `Error`, for the same reason `mockGroups` refuses that way: a
				// message-shaped refusal would make the Tauri path the only one
				// where discriminating on it works.
				throw {
					DeviceNotFound: `${participant} — no sweep has seen it yet`,
				};
			}

			switch (request.type) {
				// A WiZ bulb answers the same three, in memory exactly alike: one
				// shelf serves both, since a mock may have only one
				// `run_capability`.
				case 'TwinklySetPower':
				case 'WizSetPower':
					strip.on = request.args.on;
					return { type: 'Ok' };

				case 'TwinklySetColor':
				case 'WizSetColor':
					strip.color = request.args.color;
					return { type: 'Ok' };

				case 'TwinklyGetLighting':
				case 'WizGetLighting':
					// A fresh object, like the IPC would give — nothing downstream
					// may ever see the same reference twice. See `mockGroups`.
					return {
						type: 'Lighting',
						value: { on: strip.on, color: strip.color },
					};

				case 'AlienwareSetPower':
					strip.on = request.args.on;
					return { type: 'Ok' };

				case 'AlienwareSetColor': {
					const zones = strip.zones ?? [];
					const named = request.args.zones;
					// Refused whole, before anything changes, like the backend.
					const unknown = named?.find(
						(id) => !zones.some((zone) => zone.id === id),
					);
					if (unknown !== undefined) {
						throw { Protocol: `${participant} has no zone ${unknown}` };
					}
					for (const zone of zones) {
						if (!named || named.includes(zone.id)) {
							zone.color = request.args.color;
						}
					}
					strip.color = zones[0]?.color ?? request.args.color;
					return { type: 'Ok' };
				}

				case 'AlienwareGetLighting':
					return {
						type: 'Lighting',
						value: {
							on: strip.on,
							color: strip.color,
							zones: (strip.zones ?? []).map((zone) => ({ ...zone })),
						},
					};
			}
		},
	};
}
