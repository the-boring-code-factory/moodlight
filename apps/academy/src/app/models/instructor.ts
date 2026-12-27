import type { Localized } from './catalogue';

/**
 * Who teaches, from the author's profile (asked 2026-12-26).
 *
 * Bundled rather than fetched: nothing crosses a boundary, so there is nothing
 * to validate. Deliberately left out of a public site: e-mail, town, current
 * employer and job search — the author decides if any of them belongs here.
 */
export type CareerStep = {
	readonly years: string;
	readonly company: string;
	readonly role: Localized;
	readonly work: Localized;
};

export const INSTRUCTOR = {
	name: 'Geoffrey Baudin',
	initials: 'GB',
	headline: {
		fr: 'Ingénieur logiciel senior · plus de 15 ans d’expérience · Alberta, Canada',
		en: 'Senior software engineer · 15+ years of experience · Alberta, Canada',
	},
	short: {
		fr: 'Je conçois et je modernise des logiciels exigeants depuis plus de quinze ans : de la CAO en C++ à la vidéo en temps réel, jusqu’aux grandes applications Angular et TypeScript. Chez CGI, j’ai formé des équipes au système de types de TypeScript. Ces cours en sont la suite.',
		en: 'I have been designing and modernising demanding software for over fifteen years: from C++ CAD to real-time video, to large Angular and TypeScript applications. At CGI, I trained teams on TypeScript’s type system. These courses carry that on.',
	},
	story: [
		{
			fr: 'J’ai commencé en 2000 par la mécanique et la CAO : six ans de C++ chez TraceParts, un esquisseur 2D, des pilotes pour AutoCAD et SolidWorks, un visualiseur 3D OpenGL. Puis la vidéo : la protection et le tatouage de contenus chez Medialive et Nagra, des analyseurs MPEG-2, un démultiplexeur pour VLC, et un brevet sur la protection des contenus multimédias.',
			en: 'I started in 2000 with mechanics and CAD: six years of C++ at TraceParts, a 2D sketcher, drivers for AutoCAD and SolidWorks, an OpenGL 3D viewer. Then video: content protection and watermarking at Medialive and Nagra, MPEG-2 parsers, a demuxer for VLC, and a patent on protecting multimedia content.',
		},
		{
			fr: 'Depuis, le web a pris le dessus : un système d’information hospitalier en microservices, le backend d’un jeu en ligne, puis des années de direction technique Angular. Ce qui revient partout : des contraintes fortes, du code qui doit durer, et des équipes à faire progresser.',
			en: 'Since then, the web took over: a hospital information system in microservices, the backend of an online game, then years of Angular technical leadership. What comes back every time: hard constraints, code that has to last, and teams to help grow.',
		},
		{
			fr: 'TypeScript est mon langage de référence. Rust, je l’ai appris comme beaucoup de développeurs apprennent un nouveau langage : en le comparant sans cesse à celui que je connais le mieux. C’est la méthode de ces cours. Chaque notion part de ce que vous savez déjà, sur le code de Moodlight, une vraie application Angular, TypeScript et Rust, et je vous montre où l’analogie tient, et où elle casse.',
			en: 'TypeScript is my reference language. I learned Rust the way many developers learn a new language: by constantly comparing it with the one I know best. That is the method of these courses. Every notion starts from what you already know, on the code of Moodlight, a real Angular, TypeScript and Rust application, and I show you where the analogy holds, and where it breaks.',
		},
	],
	career: [
		{
			years: '2022 – 2026',
			company: 'CGI',
			role: {
				fr: 'Directeur conseil, expert',
				en: 'Director consulting expert',
			},
			work: {
				fr: 'Leader technique Angular de RESERVIA, le système de réservation du site de Via Rail. Architecte du projet AGIR de la Ville de Montréal. Leader frontend chez Hydro-Québec : visualiseur WebGL de schémas électriques, bibliothèque de composants avec Storybook. Formation des équipes aux types de TypeScript et aux patrons de conception.',
				en: 'Angular technical lead on RESERVIA, the booking system behind Via Rail’s website. Architect on the City of Montréal’s AGIR project. Frontend lead at Hydro-Québec: a WebGL viewer for electrical schematics, a component library with Storybook. Trained teams on TypeScript’s types and design patterns.',
			},
		},
		{
			years: '2021 – 2022',
			company: 'Logibec',
			role: { fr: 'Leader technique', en: 'Technical lead' },
			work: {
				fr: 'Modernisation d’un logiciel de paie écrit en C vers Angular, Node.js et GraphQL ; migration vers Git et l’intégration continue.',
				en: 'Modernised payroll software written in C towards Angular, Node.js and GraphQL; moved it to Git and continuous integration.',
			},
		},
		{
			years: '2020 – 2021',
			company: 'Turbulent',
			role: {
				fr: 'Développeur backend senior',
				en: 'Senior backend developer',
			},
			work: {
				fr: 'Microservices TypeScript pour le jeu Star Citizen : CQRS, event sourcing, gRPC, Kafka, Kubernetes.',
				en: 'TypeScript microservices for the game Star Citizen: CQRS, event sourcing, gRPC, Kafka, Kubernetes.',
			},
		},
		{
			years: '2016 – 2020',
			company: 'Hôpital du Valais',
			role: { fr: 'Ingénieur logiciel', en: 'Software engineer' },
			work: {
				fr: 'Un nouveau système d’information hospitalier en microservices : GraphQL, Node.js, Angular, FHIR R4.',
				en: 'A new hospital information system in microservices: GraphQL, Node.js, Angular, FHIR R4.',
			},
		},
		{
			years: '2015 – 2016',
			company: 'DigitArena',
			role: { fr: 'Architecte de solution', en: 'Solution architect' },
			work: {
				fr: 'Remplacement en temps réel des panneaux publicitaires dans les retransmissions de football, en C++ et CUDA, avec l’équipe de recherche de l’IDIAP.',
				en: 'Real-time replacement of perimeter advertising in football broadcasts, in C++ and CUDA, with the IDIAP research team.',
			},
		},
		{
			years: '2007 – 2012',
			company: 'Medialive · Nagra',
			role: { fr: 'Architecte logiciel', en: 'Software architect' },
			work: {
				fr: 'Protection, tatouage et distribution sécurisée de vidéo ; analyseurs MPEG-2 ; un démultiplexeur pour VLC.',
				en: 'Protection, watermarking and secure distribution of video; MPEG-2 parsers; a demuxer for VLC.',
			},
		},
		{
			years: '2000 – 2006',
			company: 'TraceParts',
			role: { fr: 'Développeur C++', en: 'C++ developer' },
			work: {
				fr: 'CAO : un esquisseur 2D, des pilotes AutoCAD et SolidWorks, un visualiseur 3D OpenGL.',
				en: 'CAD: a 2D sketcher, AutoCAD and SolidWorks drivers, an OpenGL 3D viewer.',
			},
		},
	] satisfies readonly CareerStep[],
	education: {
		fr: 'Maîtrise de mécanique, CAO/FAO — Université du Littoral Côte d’Opale',
		en: 'Master’s degree in mechanics, CAD/CAM — Université du Littoral Côte d’Opale',
	},
	languages: {
		fr: 'Français (langue maternelle), anglais (professionnel)',
		en: 'French (native), English (professional)',
	},
	linkedin: 'https://www.linkedin.com/in/ahryman40k',
} as const;
