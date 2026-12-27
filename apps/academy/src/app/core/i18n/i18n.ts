import { Injectable, signal } from '@angular/core';
import type { Lang, Localized } from '../../models/catalogue';

/** The interface's own words. Course texts live in the catalogue instead. */
const WORDS = {
	tagline: {
		fr: 'Apprendre en construisant une vraie application.',
		en: 'Learn by building a real application.',
	},
	intro: {
		fr: 'Des cours vidéo et écrits, tirés du code de Moodlight : une application desktop Angular, Tauri et Rust, construite branche par branche.',
		en: 'Video and written courses, taken from the code of Moodlight: an Angular, Tauri and Rust desktop application, built branch by branch.',
	},
	available: { fr: 'Disponibles', en: 'Available' },
	roadmap: { fr: 'En préparation', en: 'Coming next' },
	planned: { fr: 'Prévu', en: 'Planned' },
	preorder: { fr: 'Précommande', en: 'Pre-order' },
	see: { fr: 'Voir le cours', en: 'See the course' },
	buy: { fr: 'Acheter le cours', en: 'Buy the course' },
	owned: { fr: 'Vous possédez ce cours', en: 'You own this course' },
	start: { fr: 'Commencer', en: 'Start' },
	demo: {
		fr: 'Mode démo : aucun paiement réel, l’achat est simulé dans ce navigateur.',
		en: 'Demo mode: no real payment, the purchase is simulated in this browser.',
	},
	contents: { fr: 'Programme', en: 'Curriculum' },
	free: { fr: 'Gratuit', en: 'Free' },
	locked: { fr: 'Réservé aux acheteurs', en: 'For buyers only' },
	notReady: { fr: 'En cours d’écriture', en: 'Being written' },
	minutes: { fr: 'min', en: 'min' },
	lessons: { fr: 'leçons', en: 'lessons' },
	videoSoon: {
		fr: 'La vidéo de cette leçon arrive bientôt. Le texte ci-dessous est complet.',
		en: 'The video for this lesson is coming soon. The text below is complete.',
	},
	paywall: {
		fr: 'Cette leçon fait partie du cours complet.',
		en: 'This lesson is part of the full course.',
	},
	previous: { fr: 'Précédente', en: 'Previous' },
	next: { fr: 'Suivante', en: 'Next' },
	back: { fr: 'Tous les cours', en: 'All courses' },
	loadError: {
		fr: 'Le contenu n’a pas pu être chargé.',
		en: 'The content could not be loaded.',
	},
	beginner: { fr: 'Débutant', en: 'Beginner' },
	intermediate: { fr: 'Intermédiaire', en: 'Intermediate' },
	advanced: { fr: 'Avancé', en: 'Advanced' },
	all: { fr: 'Tous niveaux', en: 'All levels' },
	about: { fr: 'À propos', en: 'About' },
	instructor: { fr: 'Votre formateur', en: 'Your instructor' },
	readStory: { fr: 'Mon parcours', en: 'My story' },
	career: { fr: 'Parcours', en: 'Career' },
	education: { fr: 'Formation', en: 'Education' },
	spoken: { fr: 'Langues', en: 'Languages' },
} satisfies Record<string, Localized>;

export type Word = keyof typeof WORDS;

/**
 * The current language, set from the URL (`/fr/…`, `/en/…`) by the route.
 *
 * Runtime rather than Angular's build-time i18n: one build serves both
 * languages, and switching keeps the page — a lesson exists in both.
 */
@Injectable({ providedIn: 'root' })
export class I18n {
	readonly #lang = signal<Lang>('fr');
	readonly lang = this.#lang.asReadonly();

	use(lang: Lang): void {
		this.#lang.set(lang);
		document.documentElement.lang = lang;
	}

	/** An interface word in the current language. */
	t(word: Word): string {
		return WORDS[word][this.#lang()];
	}

	/** A catalogue text in the current language. */
	pick(text: Localized): string {
		return text[this.#lang()];
	}
}

/** The visitor's preferred language among ours. */
export function preferredLang(): Lang {
	return navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}
