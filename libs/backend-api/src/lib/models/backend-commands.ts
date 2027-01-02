import type { Ambience } from './ambience';
import type { Displays } from './displays';
import type { InputStatus } from './machine';
import type { Machine } from './machine';
import type { CapabilityRequest, CapabilityResponse } from './capability';
import type { WireDeviceKind } from './device';
import type { Composition } from './composition';
import type { EffectsFile } from './effects-file';
import type { Placement } from './desk';
import type { Cadence, GroupId, GroupStatus, ParticipantId } from './group';
import type { WireTwinklyDevice } from './twinkly';
import type { WireWizBulb } from './wiz';
import type { WireAlienwareDevice } from './alienware';
import type { CacheSize, Listed, Slideshow, SlideshowStep } from './slideshow';
import type { ThemingDecision } from './theming';
import type { WallpaperSetter } from './wallpaper';

export type BackendCommands = {
	devices: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: {
			/**
			 * ⚠️ **The identifier, and the one the rest of the backend uses.**
			 * Groups name their members by serial, and `unassigned_participants`
			 * answers in serials — so anything keyed on something else can never
			 * match them.
			 *
			 * This field was in the Rust answer from the start and missing from
			 * this declaration, so the store built an id out of
			 * `vendor_id-product_id` instead. In the browser that worked,
			 * because the mock invented both halves and they agreed. Against a
			 * real daemon nothing matched: every tile showed a raw serial
			 * instead of a name and had no picture. Exactly the drift the mock
			 * is supposed to prevent and instead hid.
			 */
			serial: string;
			/**
			 * ⚠️ Narrower than the domain `Device['kind']`, which also has
			 * `strip` — a kind the store invents for a Twinkly and that no
			 * enumeration answer can carry. `WireDevice` is the schema that
			 * checks it; see `device.ts` for why `streaming` survives the cut
			 * and `strip` does not.
			 */
			kind: WireDeviceKind;
			vendor_id: number;
			product_id: number;
			name: string;
		}[];
	};
	/**
	 * Twinklys found on the local network.
	 *
	 * ⚠️ A sweep, not a cached list, so this takes a couple of seconds. Call it
	 * when the interface can afford to wait — not after every group command.
	 *
	 * `participant` is keyed by MAC, so a device that takes a new lease
	 * overnight is still the same participant. `leds` is 0 and the strings are
	 * empty for a device that answered discovery but not HTTP: it exists and
	 * saying nothing about it would look like it had been missed.
	 */
	/**
	 * Ask for a folder of wallpapers, with the platform's own picker.
	 *
	 * `null` when the dialog was dismissed. ⚠️ Not an error: changing your mind
	 * is not a failure, and an interface that apologises for it is worse than
	 * one that says nothing.
	 */
	choose_wallpaper_folder: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: string | null;
	};

	/**
	 * The images in a folder, each with a thumbnail and the colours in it.
	 *
	 * ⚠️ Decoding and cutting a folder of 4K photographs takes a moment, so this
	 * is called deliberately rather than on every refresh.
	 *
	 * The thumbnail arrives as a `data:` URI rather than a path. The webview
	 * cannot read an arbitrary path without opening the asset protocol to the
	 * whole filesystem, and the browser path has no filesystem at all — one
	 * shape works in both.
	 */
	wallpaper_bank: {
		args: { folders: string[] };
		options: Record<string, never>;
		returnType: Listed[];
	};

	/**
	 * One image's thumbnail, as a `data:` URI, from the cache when there is one.
	 *
	 * The webview cannot read an arbitrary path without opening the asset
	 * protocol to the whole filesystem, and the browser path has no filesystem
	 * at all — one shape works in both.
	 */
	wallpaper_thumbnail: {
		args: { path: string };
		options: Record<string, never>;
		returnType: string;
	};

	/** One image's colours, for the preview and for handing to a group. */
	wallpaper_palette: {
		args: { path: string };
		options: Record<string, never>;
		returnType: string[];
	};

	/** What the thumbnail cache is holding, so it can be shown and emptied. */
	wallpaper_cache: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: CacheSize;
	};

	clear_wallpaper_cache: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: null;
	};

	/**
	 * Which fit modes the setter on this machine can honour.
	 *
	 * ⚠️ Reported rather than assumed. swww's `--resize` has three values,
	 * hyprpaper has no fit argument at all — offering a mode the tool ignores
	 * is the silent no-op this application keeps finding. An empty answer means
	 * nothing here can set a wallpaper.
	 */
	wallpaper_fits: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: string[];
	};

	/** The whole slideshow: bank folders, playlist, timer, targets, battery. */
	slideshow: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: Slideshow;
	};

	/**
	 * Replace it, and write it down.
	 *
	 * ⚠️ One call for the lot rather than one per field. A tick reads the
	 * playlist, the order and the targets together, so setting them one at a
	 * time would let a rotation land between two and play an arrangement that
	 * never existed.
	 */
	set_slideshow: {
		args: { show: Slideshow };
		options: Record<string, never>;
		returnType: null;
	};

	/**
	 * A press of the show's transport: the picture changes now, desktop and
	 * followers included, and the timer starts over. Moves a paused show too —
	 * pausing holds the timer, not the reader. Answers the show as it stands.
	 */
	step_slideshow: {
		args: { step: SlideshowStep };
		options: Record<string, never>;
		returnType: Slideshow;
	};

	/**
	 * Which wallpaper setters this machine has, most appropriate first.
	 *
	 * ⚠️ An empty list is a real answer, not a failure: a desktop none of the
	 * adapters know is a situation the interface has to be able to show.
	 */
	wallpaper_setters: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: WallpaperSetter[];
	};

	/**
	 * The application's version, as `tauri.conf.json` gives it — the number
	 * the packages and the release carry. For the settings' About panel.
	 */
	app_version: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: string;
	};

	/**
	 * The machine underneath: the desktop the session reports, and whether the
	 * OpenRazer daemon answers — with its version and device count, or the
	 * reason it does not. For the settings page.
	 */
	machine: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: Machine;
	};

	/**
	 * The displays, switched-off ones included, as the compositor lists them.
	 * `compositor` is the settings' choice; null to detect it from the session.
	 */
	displays: {
		args: { compositor: string | null };
		options: Record<string, never>;
		returnType: Displays;
	};

	/**
	 * Who makes the desktop's colours follow the wallpaper on this machine:
	 * the context found, every strategy's verdict in the order asked, the one
	 * chosen and the role it gives Moodlight (delegate, drive, advise).
	 */
	theming: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: ThemingDecision;
	};

	/**
	 * What the reaction channel can hear: whether presses are being read, from
	 * which devices, or why not — the `input` group missing, most often.
	 */
	input_access: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: InputStatus;
	};

	/**
	 * Put an image on the desktop. Answers with the name of the setter that
	 * did it, and refuses when nothing here can.
	 */
	set_wallpaper: {
		args: { path: string; fit?: string };
		options: Record<string, never>;
		returnType: string;
	};

	twinkly_devices: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: WireTwinklyDevice[];
	};

	/**
	 * One device capability, on any participant — a Razer serial or a
	 * `twinkly-<mac>`. The request's `type` decides which protocol answers;
	 * the caller never has to know. See `capability.ts` for the request and
	 * response unions and for why they are narrower than what Rust accepts.
	 */
	run_capability: {
		args: { participant: ParticipantId; request: CapabilityRequest };
		options: Record<string, never>;
		returnType: CapabilityResponse;
	};

	/**
	 * Turn the backend's Twinkly poller on or off — the backend half of the
	 * sources switch. While on, the network is re-swept every few seconds and
	 * a change arrives as a `twinkly_devices_changed` event; off means off,
	 * exactly like the switch promises. Idempotent, so the preference can be
	 * asserted at every launch.
	 */
	watch_twinkly: {
		args: { enabled: boolean };
		options: Record<string, never>;
		returnType: null;
	};

	/**
	 * WiZ bulbs found on the local network — a sweep like `twinkly_devices`,
	 * so a couple of seconds. Keyed by MAC.
	 */
	wiz_bulbs: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: WireWizBulb[];
	};

	/**
	 * The Alienware lighting controllers of this machine. Reads sysfs only —
	 * no sweep, no poller — so it is quick, and asked alongside the sweeps.
	 */
	alienware_devices: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: WireAlienwareDevice[];
	};

	/**
	 * Turn the backend's WiZ poller on or off — `watch_twinkly`'s twin, for
	 * the WiZ switch. A change arrives as `wiz_bulbs_changed`.
	 */
	watch_wiz: {
		args: { enabled: boolean };
		options: Record<string, never>;
		returnType: null;
	};

	// ── groups ────────────────────────────────────────────────────────────────
	//
	// A group is a set of participants and one ambience across them. Every
	// change is written to disk by the backend before it answers, so what is
	// read here is always what a restart would restore.
	//
	// The names are snake_case because that is what `tauri::generate_handler!`
	// registers from the Rust function names.

	groups: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: GroupStatus[];
	};

	/** Participants no group has claimed: not driven, and not broken. */
	unassigned_participants: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: ParticipantId[];
	};

	create_group: {
		args: { name: string; members: ParticipantId[]; ambience: Ambience };
		options: Record<string, never>;
		returnType: GroupId;
	};

	rename_group: {
		args: { id: GroupId; name: string };
		options: Record<string, never>;
		returnType: null;
	};

	/** Rejected when a participant already belongs to another group. */
	set_group_members: {
		args: { id: GroupId; members: ParticipantId[] };
		options: Record<string, never>;
		returnType: null;
	};

	/** Takes effect at once on a running group. */
	set_group_ambience: {
		args: { id: GroupId; ambience: Ambience };
		options: Record<string, never>;
		returnType: null;
	};

	/** Applies on the next start. */
	set_group_cadence: {
		args: { id: GroupId; cadence: Cadence };
		options: Record<string, never>;
		returnType: null;
	};

	start_group: {
		args: { id: GroupId };
		options: Record<string, never>;
		returnType: null;
	};

	/** The devices keep the last frame; stopping is not going dark. */
	stop_group: {
		args: { id: GroupId };
		options: Record<string, never>;
		returnType: null;
	};

	remove_group: {
		args: { id: GroupId };
		options: Record<string, never>;
		returnType: null;
	};

	/**
	 * Gives a group a studio composition — a copy, drawn at once by a running
	 * group. Like other colours, it ends the group's following the show.
	 */
	set_group_composition: {
		args: { id: GroupId; composition: Composition };
		options: Record<string, never>;
		returnType: null;
	};

	/**
	 * Makes groups follow the library's composition of this id, as a group
	 * can follow the show: drawn at once, and again each time it is saved.
	 * Ends their following the show. Refused for an id not in the library.
	 */
	follow_composition: {
		args: { ids: GroupId[]; composition: string };
		options: Record<string, never>;
		returnType: null;
	};

	// ── the studio ────────────────────────────────────────────────────────────
	//
	// Compositions kept by id in `compositions.json`. A group follows one by
	// its id (`follow_composition`).

	compositions: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: Composition[];
	};

	/**
	 * Replaces the one kept under its id — renamed or not — or adds it;
	 * refused without a name. The studio calls it as the work is edited.
	 */
	save_composition: {
		args: { composition: Composition };
		options: Record<string, never>;
		returnType: null;
	};

	remove_composition: {
		args: { id: string };
		options: Record<string, never>;
		returnType: null;
	};

	/**
	 * Writes a file of effects the studio built (`effects-file.ts`) where the
	 * user picks (`<suggested>.json`), and says where; `null` when the dialog
	 * was dismissed.
	 */
	export_compositions: {
		args: { file: EffectsFile; suggested: string };
		options: Record<string, never>;
		returnType: string | null;
	};

	/**
	 * The content of a file the user picks — not yet in the library, and to
	 * be validated as an `EffectsFile`; `null` when the dialog was dismissed.
	 * Refused for a file that is not one of Moodlight's effects, or newer.
	 */
	import_compositions: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: Record<string, unknown> | null;
	};

	/**
	 * Where each device stands on the studio's desk, from `desk.json`. A device
	 * missing from it has not been moved: the interface places it by kind.
	 */
	desk: {
		args: Record<string, never>;
		options: Record<string, never>;
		returnType: Placement[];
	};

	/** Replaces the arrangement; refused for a device placed twice. */
	set_desk: {
		args: { placements: Placement[] };
		options: Record<string, never>;
		returnType: null;
	};
};
