import { TestBed } from '@angular/core/testing';
import type { Course } from '../../models/catalogue';
import { MockCommerce } from './commerce';

const course = { slug: 'ts-rust-mirror' } as Course;

describe('MockCommerce', () => {
	beforeEach(() => {
		localStorage.clear();
		TestBed.configureTestingModule({ providers: [MockCommerce] });
	});

	it('owns nothing at first', () => {
		expect(TestBed.inject(MockCommerce).owned().size).toBe(0);
	});

	it('owns a course once it is bought, and remembers it', async () => {
		await TestBed.inject(MockCommerce).checkout(course);
		expect(TestBed.inject(MockCommerce).owned().has('ts-rust-mirror')).toBe(
			true,
		);
		expect(new MockCommerce().owned().has('ts-rust-mirror')).toBe(true);
	});

	it('ignores storage it did not write', () => {
		localStorage.setItem('academy.owned', '{"ts-rust-mirror": true}');
		expect(new MockCommerce().owned().size).toBe(0);
		localStorage.setItem('academy.owned', 'not json');
		expect(new MockCommerce().owned().size).toBe(0);
	});
});
