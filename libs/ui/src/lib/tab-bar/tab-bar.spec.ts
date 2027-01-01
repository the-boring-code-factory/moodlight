import { fireEvent, render, screen } from '@testing-library/angular';
import { TabBar, type TabBarOption } from './tab-bar';

const TABS: TabBarOption[] = [
	{ value: 'devices', label: 'Devices' },
	{ value: 'layers', label: 'Layers' },
	{ value: 'notes', label: 'Notes' },
];

const setup = (inputs: Record<string, unknown> = {}) =>
	render(TabBar, {
		inputs: { options: TABS, ariaLabel: 'Side', idPrefix: 'side', ...inputs },
	});

const tab = (name: string) => screen.getByRole('tab', { name });

describe('TabBar', () => {
	it('is a named tab list, the first tab shown until one is chosen', async () => {
		await setup();

		expect(screen.getByRole('tablist', { name: 'Side' })).toBeVisible();
		expect(tab('Devices')).toHaveAttribute('aria-selected', 'true');
		expect(tab('Layers')).toHaveAttribute('aria-selected', 'false');
	});

	it('points each tab at its panel, by the prefix', async () => {
		await setup();

		expect(tab('Layers')).toHaveAttribute('id', 'side-tab-layers');
		expect(tab('Layers')).toHaveAttribute('aria-controls', 'side-panel-layers');
	});

	it('keeps one tab stop, on the tab shown', async () => {
		await setup({ value: 'layers' });

		expect(tab('Layers')).toHaveAttribute('tabindex', '0');
		expect(tab('Devices')).toHaveAttribute('tabindex', '-1');
	});

	it('writes a click back into the model', async () => {
		const { fixture } = await setup();

		tab('Notes').click();
		fixture.detectChanges();

		expect(fixture.componentInstance.value()).toBe('notes');
		expect(tab('Notes')).toHaveAttribute('aria-selected', 'true');
	});

	it('moves with the arrows, round the ends, and with Home and End', async () => {
		const { fixture } = await setup();
		const press = (name: string, key: string) => {
			fireEvent.keyDown(tab(name), { key });
			fixture.detectChanges();
		};

		press('Devices', 'ArrowLeft');
		expect(fixture.componentInstance.value()).toBe('notes');
		expect(tab('Notes')).toHaveFocus();

		press('Notes', 'ArrowRight');
		expect(fixture.componentInstance.value()).toBe('devices');

		press('Devices', 'End');
		expect(fixture.componentInstance.value()).toBe('notes');

		press('Notes', 'Home');
		expect(fixture.componentInstance.value()).toBe('devices');
	});
});
