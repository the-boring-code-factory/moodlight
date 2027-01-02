import '@angular/compiler';
import '@analogjs/vitest-angular/setup-zone';
import '@testing-library/jest-dom/vitest';

import { getTestBed } from '@angular/core/testing';
import {
	BrowserTestingModule,
	platformBrowserTesting,
} from '@angular/platform-browser/testing';

getTestBed().initTestEnvironment(
	BrowserTestingModule,
	platformBrowserTesting(),
);

// A test drives the page as Playwright does: no walkthrough opens by itself
// over it (`offerWalkthrough`). A spec of the first visit sets it back.
Object.defineProperty(navigator, 'webdriver', {
	configurable: true,
	get: () => true,
});
