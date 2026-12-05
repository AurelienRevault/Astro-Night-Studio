// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import "@fontsource-variable/atkinson-hyperlegible-next";
import { createApp } from "vue";
import App from "./App.vue";
import "./style.css";
import { init } from "./store";

createApp(App).mount("#app");
void init();
