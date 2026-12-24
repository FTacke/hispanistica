/**
 * Single source of the site's editorial content: profile and external profile links, short biography, steering
 * of "Updates", research lines and the project registry (with each project's external links). Bibliographic data
 * live in ./publications.ts and are never duplicated here: entries only reference work ids, topic ids and slugs.
 */

export const nav = [
  { id: 'research', label: 'Research', href: '/research/' },
  { id: 'projects', label: 'Projects', href: '/projects/' },
  { id: 'publications', label: 'Publications', href: '/publications/' },
  { id: 'talks', label: 'Talks', href: '/talks/' },
  { id: 'teaching', label: 'Teaching', href: '/teaching/' },
  /* only in the menu once a research note is published (layouts/SiteLayout.astro) */
  { id: 'notes', label: 'Research Notes', href: '/notes/' }
] as const;
export type NavId = (typeof nav)[number]['id'] | '';

/** Name of the site and the one pattern of browser titles: "Page | Felix Tacke · Hispanistica". */
export const siteName = 'Hispanistica';
export const siteTitle = (page?: string) => (page ? `${page} | ` : '') + `${profile.name} · ${siteName}`;

/** Every external profile address, once. Footer, home page and pages use these. */
export const profileUrls = {
  university: 'https://uni-marburg.de/YW1KYG',
  orcid: 'https://orcid.org/0000-0002-6716-7839',
  github: 'https://github.com/FTacke',
  researchgate: 'https://www.researchgate.net/profile/Felix-Tacke'
};

export const profile = {
  name: 'Felix Tacke',
  title: 'Professor of Hispanic Linguistics',
  photo: '/img/felix-tacke-round.jpg',
  photoAlt: 'Portrait of Felix Tacke',
  university: 'Marburg University',
  affiliations: [
    { label: 'Institute of Romance Philology', href: 'https://www.uni-marburg.de/de/fb10/romanistik' },
    { label: 'Research Center Deutscher Sprachatlas (DSA)', href: 'https://www.uni-marburg.de/en/fb09/dsa' }
  ],
  /** one line on the home page */
  links: [
    { label: 'Profile', href: profileUrls.university },
    { label: 'ORCID', href: profileUrls.orcid },
    { label: 'GitHub', href: profileUrls.github },
    { label: 'ResearchGate', href: profileUrls.researchgate }
  ],
  email: 'felix.tacke@uni-marburg.de'
};

/** Third-person short biography, written to be reused for talk announcements, conference programmes and publisher information. */
export const bio =
  'Felix Tacke is Professor of Hispanic Linguistics at Marburg University. Trained as a Romance philologist, he works comparatively across the Romance languages. ' +
  'His current research focuses on linguistic variation and language dynamics, particularly on standardization and pluricentricity in Spanish, combining linguistic research with digital and corpus-based methods. ' +
  'He also investigates multilingual practices and sociolinguistic networks in contexts of migration. ' +
  'His digital humanities projects connect linguistic research with university teaching, teacher education and the development of open educational resources.';

/**
 * "Updates" on the home page: upcoming talks (data/editorial/talks.json) and, selected automatically by publication
 * date (rule: src/lib/recency.ts), current publications and featured research notes. The lists steer it: work ids (DOI
 * or stable id from data/orcid/works.json), `notes/<name>`, or in `recentExclude` also `talks/<id>`. Priority entries
 * come first, in this order, and may be reviews, research data or introductions; they too are only shown while they are
 * current. Details: docs/content-guide.md.
 */
export const recentPriority: string[] = [];
export const recentExclude: string[] = [];
export const recentMax = 3;
export const upcomingMax = 2;

/* ------------------------------------------------------------------ research ---------- */
export interface Area {
  id: string;
  group: 'current' | 'broader';
  title: string;
  text: string;
  /** topic ids (data/editorial/themes.json); "Related work" links the lists filtered by any of them */
  topics: string[];
  projects: string[];
}

export const areas: Area[] = [
  {
    id: 'standardization-variation', group: 'current',
    title: 'Standardization, Variation and Language Dynamics',
    text: 'How do standard varieties emerge, how do they differ from one another, and how do they change? Standard languages are understood not only as products of codification but also as the outcome of informal standardization in public communication and of regionalization. For Spanish, the focus lies on pluricentricity: national standard varieties are described empirically, as configurations of standard usage across many linguistic features rather than as deviations from a single reference norm. The Romance languages provide the comparative frame.',
    topics: ['variation-standardization'],
    projects: ['dfg-pluricentricity']
  },
  {
    id: 'digital-corpus', group: 'current',
    title: 'Digital and Corpus Linguistics',
    text: 'Corpora, annotation procedures, and search interfaces are treated as integral components of the research design. They are developed as documented and versioned research infrastructures, guided by FAIR and open science principles, with data and tools made available for reuse in research and teaching wherever copyright and data protection permit. A particular interest lies in combining automated and AI-assisted methods for large-scale corpus construction with systematic evaluation and scientific quality control.',
    topics: ['digital-corpus'],
    projects: ['corapan-research', 'copre-pan', 'promat']
  },
  {
    id: 'multilingualism-networks', group: 'current',
    title: 'Multilingualism, Migration and Sociolinguistic Networks',
    text: 'How do speakers live with several languages in everyday life, and how are their linguistic practices tied to social networks? This research line addresses multilingual repertoires and language experience in contexts of migration, in particular among Latin American migrants in Marburg. It is carried out together with students, who take part in the empirical work.',
    topics: ['multilingualism-migration'],
    projects: ['mares']
  },
  {
    id: 'diversity-policy', group: 'broader',
    title: 'Language Policy, Linguistic Diversity and Minority Languages',
    text: 'Language policy is examined as the framework in which linguistic diversity is protected, regulated or restricted. The research combines the analysis of legal and institutional frameworks, above all the European Charter for Regional or Minority Languages, with questions of language and space, such as territoriality, and with language ideologies in public discourse. Case studies range from Catalan in the press to the relation between minority languages and democracy in Germany and Spain.',
    topics: ['language-policy-minority', 'language-space'],
    projects: []
  },
  {
    id: 'historical-comparative', group: 'broader',
    title: 'Historical and Comparative Romance Linguistics',
    text: 'The historical syntax and pragmatics of Romance languages are studied comparatively across Spanish, French, Italian and Portuguese and across medieval and modern stages. Particular attention is paid to deictic and presentative constructions and to the ways in which speakers direct attention. The work is complemented by studies on Anglo-Norman, and the historical perspective also informs how language history is taught.',
    topics: ['historical-linguistics'],
    projects: []
  },
  {
    id: 'construction-grammar', group: 'broader',
    title: 'Construction Grammar, Cognition and Discourse',
    text: 'Construction grammar, discourse traditions and genres are brought together in a usage-based view of how form, context and text type interact. The question is how conventionalized pairings of form and meaning are shaped by the communicative conditions in which they are used. This line of research led to an edited volume on constructions, contexts and genres (2024).',
    topics: ['grammar-cognition-discourse'],
    projects: []
  }
];

/* ------------------------------------------------------------------ projects ---------- */
export type TileVariant = 'dfg' | 'corapan' | 'coprepan' | 'mares';
export type ProjectGroup = 'research' | 'corpora' | 'teaching' | 'earlier';
export interface ProjectLink { label: string; href: string }
interface ProjectEntry {
  slug: string;
  name: string;
  /** label of the project pill on research notes, where the name alone does not say enough */
  pill?: string;
  /** one short sentence for the overview (the logo already carries the name) */
  card: string;
  group: ProjectGroup;
  href: string;
  /** external resources shown under the introduction of the project page; the first one is the main entry point */
  links?: ProjectLink[];
  /** presentations and videos, a text line at the end of the project page */
  media?: ProjectLink[];
  /**
   * What the project page leaves out under "Related work". This is display only: the assignments stay with the
   * publications (curation.json) and talks (talks.json) and keep working in the filters of the overview pages.
   */
  related?: {
    /** false: no talk list on the page */
    talks?: boolean;
    /** false: research data are not listed again, the page links the records itself */
    data?: boolean;
  };
}
/** Every project has exactly one logo: an image, or a typographic one drawn by TypoBanner. */
export type Project = ProjectEntry & ({ img: string; tile?: never } | { tile: TileVariant; img?: never });

const p = (slug: string) => `/projects/${slug}/`;
const doi = (id: string) => `https://doi.org/${id}`;

export const dfg = {
  title: 'Profiling Spanish Pluricentricity: National Standard Varieties as Configurations of Standard Usage',
  number: '589066669',
  years: '2027–2030',
  period: '1 February 2027 – 31 January 2030',
  funder: 'Deutsche Forschungsgemeinschaft (DFG)'
};

/**
 * Project registry. `corapan` keeps its old URL and now denotes the Public Pilot Corpus (published works, Zenodo
 * records and links in circulation describe that corpus); the current research corpus lives at `corapan-research`.
 */
export const projects: Project[] = [
  { slug: 'dfg-pluricentricity', name: 'Profiling Spanish Pluricentricity', pill: 'Profiling Spanish Pluricentricity (DFG)', card: `DFG project on national standard varieties of Spanish as configurations of standard usage, ${dfg.years}.`, tile: 'dfg', group: 'research', href: p('dfg-pluricentricity') },
  { slug: 'mares', name: 'MARES', card: 'Networks, multilingualism and everyday language experience of Latin American migrants in Marburg.', tile: 'mares', group: 'research', href: p('mares') },
  { slug: 'corapan-research', name: 'CO.RA.PAN', card: 'A large corpus of professional radio speech from the Spanish-speaking world, built with AI-assisted, quality-controlled procedures.', tile: 'corapan', group: 'corpora', href: p('corapan-research') },
  { slug: 'copre-pan', name: 'CO.PRE.PAN', card: 'A continuously growing corpus of Spanish-language online press, methodologically aligned with CO.RA.PAN.', tile: 'coprepan', group: 'corpora', href: p('copre-pan') },
  { slug: 'linguistik', name: 'Linguistik im Spanischunterricht', card: 'Open digital textbook for (prospective) teachers of Spanish, with embedded audio and interactive maps.', img: '/img/projects/linguistik.jpg', group: 'teaching', href: p('linguistik'),
    links: [
      { label: 'Digital book', href: 'https://linguistik.hispanistica.com' },
      { label: 'GitHub', href: 'https://github.com/FTacke/linguistik' },
      { label: 'DOI (textbook)', href: doi('10.17192/openumr/598.2') },
      { label: 'DOI (code)', href: doi('10.5281/zenodo.19255666') }
    ] },
  { slug: 'games', name: 'Games.Hispanistica', card: 'A gamified extension of the digital textbook, translating linguistic concepts into interactive learning activities.', img: '/img/projects/games.jpg', group: 'teaching', href: p('games'),
    links: [
      { label: 'Web application', href: 'https://games.hispanistica.com' },
      { label: 'GitHub', href: 'https://github.com/FTacke/hispanistica_games' }
    ] },
  { slug: 'promat', name: 'Pronunciation Matters', card: 'Authentic learner speech in English, French, Spanish and German for research, university teaching and schools.', img: '/img/projects/promat.jpg', group: 'teaching', href: p('promat'),
    links: [
      { label: 'pronunciation-matters.de', href: 'https://pronunciation-matters.de/' },
      { label: 'GitHub', href: 'https://github.com/FTacke/promat-webapp' }
    ],
    media: [
      { label: 'Project presentation (German)', href: 'https://youtu.be/ucvpPAONGoY' },
      { label: 'Project follow-up (German)', href: 'https://youtu.be/32Ws06xpVPY' }
    ] },
  { slug: 'corapan', name: 'CO.RA.PAN – Public Pilot Corpus', card: 'The publicly searchable pilot corpus of about 1.5 million words, with web application and data releases.', img: '/img/projects/corapan.jpg', group: 'earlier', related: { talks: false, data: false }, href: p('corapan'),
    links: [
      { label: 'Web application', href: 'https://corapan.hispanistica.com' },
      { label: 'GitHub', href: 'https://github.com/FTacke/corapan-webapp' },
      { label: 'DOI (web application)', href: doi('10.5281/zenodo.17834023') }
    ] },
  { slug: 'marele', name: 'MAR.ELE', card: 'Corpus of Spanish pronunciation by learners in Marburg, with web application and data access on request.', img: '/img/projects/marele.jpg', group: 'earlier', related: { data: false }, href: p('marele'),
    links: [
      { label: 'Web application', href: 'https://marele.hispanistica.com' },
      { label: 'GitHub', href: 'https://github.com/FTacke/marele-webapp' },
      { label: 'DOI (web application)', href: doi('10.5281/zenodo.15373525') },
      { label: 'DOI (corpus)', href: doi('10.5281/zenodo.15373537') }
    ] }
];
export const projectBySlug = (slug: string) => projects.find((x) => x.slug === slug);

export const projectGroups: { id: ProjectGroup; title: string; href?: string }[] = [
  { id: 'research', title: 'Research projects' },
  { id: 'corpora', title: 'Panhispanic Media Corpora', href: '/projects/panhispanic-media-corpora/' },
  { id: 'teaching', title: 'Teaching & digital resources' },
  { id: 'earlier', title: 'Earlier projects' }
];

/** Umbrella name of the two corpora: an explanatory page, not a project of its own (never listed as one). */
export const umbrella = { slug: 'panhispanic-media-corpora', name: 'Panhispanic Media Corpora', href: p('panhispanic-media-corpora') };
/** Slugs that may carry publications and updates (projects plus the umbrella name). */
export const projectSlugs = [...projects.map((x) => x.slug), umbrella.slug];
export const projectName = (slug: string) => projectBySlug(slug)?.name ?? (slug === umbrella.slug ? umbrella.name : slug);
export const projectPill = (slug: string) => projectBySlug(slug)?.pill ?? projectName(slug);
export const projectHref = (slug: string) => projectBySlug(slug)?.href ?? (slug === umbrella.slug ? umbrella.href : p(slug));
