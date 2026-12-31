---
title: What's new
---

<script setup lang="ts">
import Releases from './.vitepress/theme/Releases.vue';
import { data as releases } from './releases.data.mts';
</script>

# What's new

What each version changed for you, newest first. The full list of changes is
on GitHub, behind each version's link.

<Releases :releases="releases" />
