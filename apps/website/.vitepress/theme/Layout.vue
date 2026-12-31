<script setup lang="ts">
import { useData, useRoute, withBase } from 'vitepress';
import { computed } from 'vue';
import { useReveal } from './reveal';

const { page, frontmatter } = useData();
const route = useRoute();
useReveal(
  computed(() => Boolean(frontmatter.value['home'])),
  computed(() => route.path),
);
const REPOSITORY = 'https://github.com/the-boring-code-factory/moodlight';
// Where donations go. Also in .github/FUNDING.yml, which puts the same link
// behind the repository's Sponsor button. Left empty, the icon is hidden.
const DONATE = 'https://liberapay.com/Ahryman40k';
const LINKS = [
  { text: 'Features', path: '/features' },
  { text: 'Screenshots', path: '/gallery' },
  { text: 'Devices', path: '/devices' },
  { text: 'Download', path: '/download' },
  { text: "What's new", path: '/whats-new' },
];
const here = (path: string) =>
  route.path.replace(/\.html$/, '') === withBase(path) ? 'page' : undefined;
</script>

<template>
  <a class="skip" href="#content">Skip to content</a>
  <header class="top">
    <a class="top__home" :href="withBase('/')">
      <img
        :src="withBase('/mark.svg')"
        alt=""
        width="30"
        height="30"
      />Moodlight
    </a>
    <nav aria-label="Main">
      <a
        v-for="link in LINKS"
        :key="link.path"
        :href="withBase(link.path)"
        :aria-current="here(link.path)"
        >{{ link.text }}</a
      >
      <!-- The developer docs are not published for now: see website.yml. -->
      <span class="top__icons">
        <a :href="REPOSITORY" aria-label="Source code on GitHub" title="GitHub">
          <!-- GitHub's mark (Octicons, MIT). -->
          <svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true">
            <path
              fill="currentColor"
              d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"
            />
          </svg>
        </a>
        <a
          v-if="DONATE"
          :href="DONATE"
          aria-label="Donate to Moodlight on Liberapay"
          title="Donate"
        >
          <!-- A heart (Octicons, MIT). -->
          <svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true">
            <path
              fill="currentColor"
              d="m8 14.25.345.666a.75.75 0 0 1-.69 0l-.008-.004-.018-.01a7.152 7.152 0 0 1-.31-.17 22.055 22.055 0 0 1-3.434-2.414C2.045 10.731 0 8.35 0 5.5 0 2.836 2.086 1 4.25 1 5.797 1 7.153 1.802 8 3.02 8.847 1.802 10.203 1 11.75 1 13.914 1 16 2.836 16 5.5c0 2.85-2.045 5.231-3.885 6.818a22.066 22.066 0 0 1-3.744 2.584l-.018.01-.006.003h-.002ZM4.25 2.5c-1.336 0-2.75 1.164-2.75 3 0 2.15 1.58 4.144 3.365 5.682A20.58 20.58 0 0 0 8 13.393a20.58 20.58 0 0 0 3.135-2.211C12.92 9.644 14.5 7.65 14.5 5.5c0-1.836-1.414-3-2.75-3-1.373 0-2.609.986-3.029 2.36a.749.749 0 0 1-1.442 0C6.859 3.486 5.623 2.5 4.25 2.5Z"
            />
          </svg>
        </a>
      </span>
    </nav>
  </header>

  <main id="content">
    <article v-if="page.isNotFound" class="page">
      <h1>Nothing is lit here</h1>
      <p>
        This page does not exist. <a :href="withBase('/')">Back to the start</a>
      </p>
    </article>
    <Content v-else-if="frontmatter.home" />
    <article v-else class="page"><Content /></article>
  </main>

  <footer class="foot">
    <p>
      Moodlight is free software under the MIT licence.
      <a :href="REPOSITORY">Source on GitHub</a>
      <a :href="`${REPOSITORY}/issues`">Report a problem</a>
    </p>
    <p class="foot__legal">
      Moodlight is an independent project. It is not affiliated with, endorsed
      by or supported by Razer Inc., Ledworks (Twinkly), Signify (WiZ) or Dell
      (Alienware). Razer, Chroma and Synapse are trademarks of Razer Inc.
      Alienware is a trademark of Dell Inc. Linux® is the registered trademark
      of Linus Torvalds in the U.S. and other countries.
    </p>
  </footer>
</template>
