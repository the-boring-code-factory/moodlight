import {
	ChangeDetectionStrategy,
	Component,
	computed,
	input,
	output,
} from '@angular/core';
import {
	COMPOSITOR_LABELS,
	COMPOSITORS,
	type Display,
	type Displays,
	type InputStatus,
	type Machine,
} from '@moodlight/backend-api';
import { Panel, Select, type SelectOption } from '@moodlight/ui';
import type { CompositorChoice } from '../../models/compositor-choice';

/** What a select cannot carry: `null`. */
const DETECT = 'detect';

/**
 * How to let the session open the Razer input nodes — and nothing else.
 *
 * Joining the `input` group would also do, and would hand every keyboard on
 * the machine to every program the user runs. This rule tags only the event
 * nodes of USB vendor `1532` (Razer) with `uaccess`, so logind grants them to
 * whoever is logged in at the seat; the reader opens exactly those nodes, the
 * `/dev/input/eventN` behind `/dev/input/by-id/usb-…Razer…-event-*`. The
 * number keeps it before `73-seat-late.rules`, which applies the tag. No new
 * login is needed: the trigger re-applies the rules to the plugged devices.
 */
const UDEV_ADVICE =
	'allow your session to open the Razer input nodes with a udev rule: ' +
	`echo 'SUBSYSTEM=="input", KERNEL=="event*", ATTRS{idVendor}=="1532", TAG+="uaccess"' ` +
	'| sudo tee /etc/udev/rules.d/70-moodlight-razer.rules, ' +
	'then sudo udevadm control --reload && sudo udevadm trigger --subsystem-match=input';

/** One line of the report: what it is about, and what is true of it. */
type Row = { what: string; state: string; ok: boolean };

/**
 * What is underneath the application: the desktop, the OpenRazer daemon, and
 * the Twinkly support — what Polychromatic shows, so "no devices" can be told
 * apart from "nothing is listening for them".
 *
 * Presentational: it is handed the report and says what it means. The route
 * fetches it (§5), and the Twinkly line comes from what discovery has already
 * found rather than from the backend — Twinkly is a library built into this
 * application, not a program beside it, so there is nothing to ask a machine
 * about it.
 */
@Component({
	selector: 'machine-panel',
	templateUrl: './machine-panel.html',
	styleUrl: './machine-panel.scss',
	imports: [Panel, Select],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MachinePanel {
	/** `undefined` while the report is on its way, or when it was unreadable. */
	readonly machine = input<Machine | undefined>(undefined);

	/** Whether the Twinkly source is switched on, and what it last found. */
	readonly twinkly = input<{ enabled: boolean; found: number }>({
		enabled: true,
		found: 0,
	});

	/** The same, for the WiZ source. */
	readonly wiz = input<{ enabled: boolean; found: number }>({
		enabled: true,
		found: 0,
	});

	/** The same, for this machine's own Alienware lighting. */
	readonly alienware = input<{ enabled: boolean; found: number }>({
		enabled: true,
		found: 0,
	});

	/** The displays as the compositor listed them; `undefined` until asked. */
	readonly displays = input<Displays | undefined>(undefined);

	/** What the reaction channel can hear; `undefined` until asked. */
	readonly input = input<InputStatus | undefined>(undefined);

	/** Which compositor is asked — `null` when it is detected. */
	readonly compositor = input<CompositorChoice>(null);

	readonly compositorChange = output<CompositorChoice>();

	protected readonly compositorOptions: readonly SelectOption[] = [
		{ value: DETECT, label: 'Detect from the session' },
		...COMPOSITORS.map((name) => ({
			value: name,
			label: COMPOSITOR_LABELS[name],
		})),
	];

	protected readonly compositorValue = computed(
		() => this.compositor() ?? DETECT,
	);

	protected onCompositor(value: string | undefined): void {
		const chosen = COMPOSITORS.find((name) => name === value) ?? null;
		this.compositorChange.emit(chosen);
	}

	/** What the compositor answered, in words — or why there is no list. */
	protected readonly displaysState = computed<Omit<Row, 'what'>>(() => {
		const displays = this.displays();
		if (!displays) return { state: 'Not known yet', ok: false };
		switch (displays.state) {
			case 'listed': {
				const on = displays.displays.filter((d) => d.enabled).length;
				const off = displays.displays.length - on;
				const asked = `${COMPOSITOR_LABELS[displays.compositor]}${displays.chosen ? ' (chosen)' : ''}`;
				return {
					state: `${on} on${off ? `, ${off} off` : ''} — as ${asked} lists them`,
					ok: true,
				};
			}
			case 'unknown':
				// Named, so "nothing found" is not read as "nothing plugged in".
				return {
					state: displays.desktop
						? `${displays.desktop} cannot be asked yet — choose a compositor below if it speaks one of these`
						: 'The session does not say which compositor runs — choose one below',
					ok: false,
				};
			case 'failed':
				return {
					state: `${COMPOSITOR_LABELS[displays.compositor]} did not answer — ${displays.reason}`,
					ok: false,
				};
		}
	});

	/** The list itself, enabled first as the backend sorted them. */
	protected readonly displayList = computed<readonly Display[]>(() => {
		const displays = this.displays();
		return displays?.state === 'listed' ? displays.displays : [];
	});

	protected describe(display: Display): string {
		const mode = display.mode;
		if (!display.enabled || !mode) return 'Switched off';
		const size = `${mode.width} × ${mode.height}`;
		const rate = mode.refresh
			? ` at ${Math.round(mode.refresh * 100) / 100} Hz`
			: '';
		const scale = mode.scale && mode.scale !== 1 ? `, scale ${mode.scale}` : '';
		return `${size}${rate}${scale}`;
	}

	protected readonly rows = computed<Row[]>(() => {
		const machine = this.machine();
		const twinkly = this.twinkly();
		const strips = `${twinkly.found} ${twinkly.found === 1 ? 'strip' : 'strips'}`;
		const wiz = this.wiz();
		const bulbs = `${wiz.found} ${wiz.found === 1 ? 'bulb' : 'bulbs'}`;
		const alienware = this.alienware();

		return [
			{
				what: 'Desktop',
				...this.#desktop(machine),
			},
			{
				what: 'OpenRazer',
				...this.#openrazer(machine),
			},
			{
				what: 'Key presses',
				...this.#presses(this.input()),
			},
			{
				what: 'Twinkly',
				// Built in, so it is never missing — only switched off.
				state: twinkly.enabled
					? `Built in — ${strips} found on the network`
					: 'Built in — not looked for (switched off above)',
				ok: twinkly.enabled,
			},
			{
				what: 'WiZ',
				state: wiz.enabled
					? `Built in — ${bulbs} found on the network`
					: 'Built in — not looked for (switched off above)',
				ok: wiz.enabled,
			},
			{
				what: 'Alienware',
				state: alienware.enabled
					? alienware.found > 0
						? 'Built in — the lighting of this machine was found'
						: 'Built in — this machine has no Alienware lighting Moodlight knows'
					: 'Built in — not looked for (switched off above)',
				ok: alienware.enabled,
			},
		];
	});

	/**
	 * Whether the reaction channel hears anything. Read only while a group that
	 * reacts is running — so "not read" is the usual, healthy answer.
	 */
	#presses(status: InputStatus | undefined): Omit<Row, 'what'> {
		if (!status) return { state: 'Not known yet', ok: false };
		const count = status.devices.length;
		switch (status.state) {
			case 'reading':
				return {
					state: `Read from ${count} Razer ${count === 1 ? 'device' : 'devices'}, for the groups that react`,
					ok: true,
				};
			case 'idle':
				return {
					state: 'Not read — only while a group that reacts is running',
					ok: true,
				};
			case 'denied':
				return { state: `Cannot be read — ${UDEV_ADVICE}`, ok: false };
			case 'noDevice':
				return {
					state: 'A group reacts, and no Razer keyboard or mouse was found',
					ok: false,
				};
			case 'unsupported':
				return {
					state:
						"Only the desktop application reads them — here, the previews answer this window's keys",
					ok: false,
				};
		}
	}

	#desktop(machine: Machine | undefined): Omit<Row, 'what'> {
		if (!machine) return { state: 'Not known yet', ok: false };
		const { desktop, kind } = machine.desktop;
		if (!desktop) {
			return { state: 'The session does not say', ok: false };
		}
		return {
			state: kind
				? `${desktop} · ${kind === 'x11' ? 'X11' : 'Wayland'}`
				: desktop,
			ok: true,
		};
	}

	#openrazer(machine: Machine | undefined): Omit<Row, 'what'> {
		if (!machine) return { state: 'Not known yet', ok: false };
		const daemon = machine.openrazer;
		if (daemon.state === 'unavailable') {
			// The reason as the backend gave it: it is the diagnosis.
			return { state: `Not reachable — ${daemon.reason}`, ok: false };
		}
		const devices = `${daemon.devices} ${daemon.devices === 1 ? 'device' : 'devices'}`;
		return { state: `${daemon.version} — ${devices}`, ok: true };
	}
}
