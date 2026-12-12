// Hand-rolled i18n — no library, two languages. Language follows the device:
// cs/sk → Czech (the app's native language), anything else → English. Read
// PER CALL (not cached at module load) so tests can flip navigator.language
// without a module reset. Registry DATA (service types, notes, church/city
// names, feast names) is never translated — only UI chrome goes through here.
export type Lang = 'cs' | 'en'

export function lang(): Lang {
  const l = typeof navigator !== 'undefined' ? (navigator.language ?? 'cs') : 'cs'
  return /^(cs|sk)/i.test(l) ? 'cs' : 'en'
}

export const locale = (): string => (lang() === 'cs' ? 'cs-CZ' : 'en-GB')

// Exported so the mirroring test can assert Object.keys(cs) === Object.keys(en)
// — otherwise there'd be no runtime check that every English string exists.
export const cs = {
  // ---- loading / geolocation ----
  loading_title: 'Hledám bohoslužby poblíž…',
  loading_prompting: 'Povolte prosím přístup k poloze v dialogu prohlížeče.',
  loading_default: 'Načítám data a zjišťuji polohu.',
  pick_manually: 'vybrat obec ručně',
  popular_cities: 'Častá města',
  mine_title: 'Moje kostely',
  mine_none_soon: 'v příštím týdnu bez bohoslužby',
  fav_label: 'Uložit mezi Moje kostely',
  fav_save: '☆ uložit',
  fav_saved: '★ uloženo',
  fav_remove: 'Odebrat z Mých kostelů',
  fav_remove_short: 'Odebrat',
  holy_tomorrow: 'Zítra je slavnost',
  holy_today: 'Dnes je slavnost',
  holy_cta: 'bohoslužby na zítra',
  feast_title: '1. a 2. listopadu',
  feast_pill_aria: 'Všech svatých a Vzpomínka na všechny věrné zemřelé',
  mass_actions_aria: 'připomenout, do kalendáře, pozvat',
  feast_none: 'Rejstřík na tento den bohoslužbu neuvádí — ověřte u farnosti.',
  no_geo_title: 'Bez přístupu k poloze',
  no_geo_body: 'Poloha slouží jen k nalezení nejbližších kostelů — nikam se neodesílá.',
  geo_fail_unavailable:
    'Polohové služby telefonu jsou vypnuté. Zapněte je v nastavení telefonu (Poloha) a pak klepněte na ',
  geo_fail_deadline:
    'Prohlížeč nedostal odpověď na dialog o povolení polohy — možná se nezobrazil. Zkontrolujte, zda smí prohlížeč používat polohu v nastavení telefonu, a klepněte na ',
  geo_fail_denied:
    'Pokud jste ji dříve zablokovali, klepněte na ikonu zámku vedle adresy stránky → Oprávnění → Poloha → Povolit, a pak na ',
  // native shell: no address bar, lock icon or browser dialog (App geoFailKey)
  no_geo_title_slow: 'Poloha se ještě načítá',
  geo_fail_native_slow:
    'Telefon zatím neposlal polohu — jakmile dorazí, seznam se ukáže sám. Můžete také klepnout na ',
  geo_fail_native_none:
    'Telefon nedokázal určit polohu. Zkontrolujte, že jsou zapnuté polohové služby, a klepněte na ',
  geo_fail_native_denied:
    'Aplikace nemá povolený přístup k poloze. Povolte ho v nastavení telefonu u aplikace Kam na mši (Poloha) a pak klepněte na ',
  retry: 'zkusit znovu',
  geo_fail_tail: '. Nebo vyhledejte obec či kostel:',
  geo_search_lead: 'Vyberte obec, nebo vyhledejte obec či kostel:',
  picking_title: 'Jiná obec nebo kostel',
  nothing_nearby_title: 'V okolí nic nenacházím',
  data_error: 'Data se nepodařilo načíst. Zkuste to prosím znovu.',
  partial_data: 'Část dat se nepodařilo načíst — seznam nemusí být úplný.',

  // ---- the hero list ----
  nearest_services: 'Nejbližší bohoslužby',
  last_known_suffix: 'poslední známá',
  last_known_solo: 'poslední známá poloha',
  locating_suffix: ' · zjišťuji aktuální…',
  from_location: 'podle vaší polohy',
  change: 'změnit',
  my_location: 'moje poloha',
  search_cta: 'Hledat obec nebo kostel…',
  map_loading: 'Načítám mapu…',
  map_offline: 'Mapa potřebuje připojení — dlaždice se do zařízení neukládají. Seznam funguje i offline.',
  show_more: 'zobrazit další',
  empty_filtered: 'Zvolenému dni a filtrům neodpovídá žádná bohoslužba v okolí.',
  empty_plain: 'V tento den není v okolí žádná bohoslužba.',
  clear_filters: 'Zrušit filtry',

  // ---- footer ----
  footer_offline: 'offline — zobrazuji uložená data',
  footer_updating: 'aktualizuji…',
  footer_asof_prefix: 'aktuální k',
  footer_free: 'zdarma, bez reklam',
  footer_support: 'Podpořit',
  footer_privacy: 'Soukromí',
  footer_data: 'Data: rejstřík',

  // ---- liturgical seasons ----
  season_ordinary: 'liturgické mezidobí',
  season_advent: 'doba adventní',
  season_christmas: 'doba vánoční',
  season_lent: 'doba postní',
  season_easter: 'doba velikonoční',

  // ---- day picker / ordo controls ----
  day_now: 'hned',
  day_today: 'dnes',
  day_tomorrow: 'zítra',
  day_sunday_full: 'neděle',
  day_group: 'Den',
  view_group: 'Zobrazení',
  view_list: 'seznam',
  view_map: 'mapa',
  wheelchair_label: 'bezbariérový přístup',
  row_route: 'trasa',
  row_web: 'web',
  day_filters_group: 'Den a filtry',
  rubric_when: 'kdy',
  anytime: 'kdykoli',
  around_word: 'kolem',
  around_prompt: 'vlastní čas',
  around_time_aria: 'Kolem času',
  band_past_title: 'dnes už proběhlo — přepne na zítra',
  rubric_range: 'okruh',
  nearby_word: 'okolí',
  any_distance: 'vše',
  rubric_what: 'co',
  filters_group_aria: 'Filtry',
  filt_mass_only: 'jen mše svaté',
  filt_barrier_free: 'bezbariérové',
  filt_greek: 'řeckokatolické',
  greek_chip: 'řeckokatolická',
  lang_all: 'jazyk: všechny',
  lang_select_aria: 'Jazyk bohoslužby',
  close_filters_aria: 'Zavřít filtry',
  filters_word: 'filtry',
  done: 'hotovo',
  clear_all: '✕', // bare glyph — '✕ zrušit' pushed itself off a 375px pill row
  clear_all_aria: 'zrušit vše',

  // ---- routes ----
  church_not_found_title: 'Kostel nenalezen',
  church_not_found_body: 'Tento odkaz nevede na žádný kostel v rejstříku.',
  detail_route_back: 'Zpět na seznam',
  loading_ellipsis: 'Načítám…',
  back_to_list: '‹ zpět na seznam',
  city_title_suffix: 'mše svatá dnes',

  // ---- search picker ----
  search_label: 'Kostel nebo obec',
  search_placeholder: 'např. Brno nebo sv. Víta',
  search_results_aria: 'Výsledky hledání',
  search_none: 'Nic nenalezeno.',
  kind_town: 'obec',

  // ---- map ----
  map_aria: 'Mapa bohoslužeb',
  map_no_match: 'pro váš výběr nic',
  map_nearest_prefix: ' — nejbližší: ',
  map_none_soon: 'žádná bohoslužba v nejbližších dnech',
  map_open: 'otevřít ›',
  map_more: 'další',

  // ---- nav sheet ----
  nav_close_aria: 'Zavřít navigaci',
  nav_rubric: 'navigovat',
  close: 'zavřít',

  // ---- church detail ----
  schedule_title: 'Pořad bohoslužeb',
  extras_title: 'Mimořádné bohoslužby',
  confession_title: 'Svátost smíření',
  confession_diocese_source: 'podle stálé zpovědní služby diecéze',
  parish_title: 'Farnost',
  no_regular_services: 'Rejstřík pro tento kostel neuvádí žádné pravidelné bohoslužby.',
  last_verified: 'naposledy ověřeno',
  data_source_note: 'údaje z rejstříku ČBK',
  data_source_rest: 'ostatní z rejstříku ČBK',
  detail_load_error: 'Rozpis bohoslužeb se nepodařilo načíst. Zkuste to prosím znovu.',
  detail_loading: 'Načítám rozpis…',
  remind: 'připomenout',
  add_calendar: 'do kalendáře',
  invite: 'pozvat',
  invite_copied: 'pozvánka zkopírována ✓',
  patron_label: 'titulární svátek (pouť)',
  remind_denied: 'povolte oznámení v Nastavení',
  remind_failed: 'nepodařilo se — zkuste znovu',
  remind_none: 'žádná nejbližší',
  share: 'sdílet',
  link_copied: 'odkaz zkopírován ✓',
  detail_navigate: 'trasa',
  now_paused: 'nyní se nekoná',
  detail_title_suffix: 'pořad bohoslužeb',
  photo_credit_prefix: 'foto:',
  service_fallback: 'bohoslužba',
  wd_mon: 'pondělí',
  wd_tue: 'úterý',
  wd_wed: 'středa',
  wd_thu: 'čtvrtek',
  wd_fri: 'pátek',
  wd_sat: 'sobota',

  // ---- feedback card ----
  ellis_very: 'Hodně by mi chyběla',
  ellis_somewhat: 'Trochu by mi chyběla',
  ellis_not: 'Nechyběla by mi',
  feedback_thanks: 'Díky, zpětnou vazbu jsme dostali. Opravu rozpisu ověříme na stránkách farnosti a zapracujeme do aplikace.',
  feedback_cta: 'Našli jste chybu v rozpisu? Napište nám',
  feedback_intro: 'Co chybí? Co nesedí? Opravu rozpisu ověříme na stránkách farnosti a zapracujeme do aplikace, ostatní píšete přímo autorovi.',
  feedback_rubric: 'Kdyby tahle aplikace zítra zmizela…',
  feedback_placeholder: 'Napište cokoli (volitelné)…',
  feedback_aria: 'Zpětná vazba',
  feedback_close: 'Zavřít',
  feedback_send: 'Odeslat',

  // ---- after-Mass witness card (pilgrim witness) ----
  fb_card_aria: 'Byli jste na této mši?',
  fb_attended_q: 'Byli jste na této mši?',
  fb_yes: 'Ano, byl/a jsem',
  fb_not_now: 'Teď ne',
  fb_never: 'Neptat se',
  fb_chips_intro: 'Co jste ocenili? (nepovinné)',
  fb_suggest_link: 'navrhnout štítek',
  fb_suggest_placeholder: 'Váš štítek',
  fb_suggest_note: 'Nezveřejní se — pomůže rozšířit nabídku štítků.',
  fb_save: 'Uložit',
  fb_saved: 'Díky. Zapsáno pro další poutníky.',
  fb_church_often: 'V tomto kostele poutníci často zmiňují',
  fb_mass_diverges: 'u této mše navíc zmiňují',
  fb_filter_group: 'Ohlasy poutníků',
  fb_filter_hint: 'Ukázat jen mše, kde poutníci zmiňují:',
  fb_list_mark_aria: 'svědectví poutníků',
  fb_map_legend: 'ohlasy poutníků',
  map_legend_match: 'vyhovuje zadání',
  map_legend_otherday: 'jiný den',
  map_legend_nonmass: 'není mše (růženec, adorace…)',
  map_otherday_hide: 'skrýt bohoslužby v jiný den',
  map_otherday_hide_short: 'skrýt',
  map_otherday_show_short: 'zobrazit',
  map_today_still: 'Dnes ještě',
  map_outside_time: 'mimo zvolený čas',
  map_outside_choice: 'mimo zadání',
  map_otherday_show: 'zobrazit bohoslužby v jiný den',
  detail_parish_web: 'Web farnosti',

  // ---- first-run intro guide ----
  intro_rubric: 'vítejte',
  intro_rubric_more: 'průvodce',
  intro_skip: 'Přeskočit',
  intro_next: 'Další',
  intro_done: 'Zavřít',
  intro_dismiss_aria: 'Zavřít průvodce',
  intro_help: 'nápověda',
  intro_card1_title: 'Najdi mši poblíž',
  intro_card1_body:
    'Aplikace se otevře na bohoslužbách ve vašem okolí. Seznam řadí nejbližší časy nahoru; na mapě je samotný čas mše značkou.',
  intro_chip_title: 'Barevný nebo šedý štítek',
  intro_chip_body:
    'Barevný štítek s časem je mše, která vyhovuje vašemu výběru (den, čas, filtry) — ještě ji stihnete. Šedý štítek se zkratkou dne (např. „út 15:00“) je vyhovující mše v jiný den.',
  intro_card2_title: 'Seznam a mapa',
  intro_card2_body: 'Mezi seznamem a mapou přepínáte přepínačem nahoře.',
  intro_card3_title: 'Barva podle dne',
  intro_card3_body:
    'Aplikace nosí liturgickou barvu dne: zelenou v mezidobí, bílou a zlatou o svátcích a ve velikonoční době, fialovou v adventu a postu, červenou o svátcích mučedníků a na Květnou neděli.',
  intro_card4_title: 'Ověř ve farnosti',
  intro_card4_body:
    'Časy pocházejí z rejstříku ČBK. Před cestou si je ověřte na webu farnosti.',
} as const

export type Key = keyof typeof cs

export const en: Record<Key, string> = {
  loading_title: 'Looking for services nearby…',
  loading_prompting: 'Please allow location access in the browser dialog.',
  loading_default: 'Loading data and finding your location.',
  pick_manually: 'pick a town manually',
  popular_cities: 'Common towns',
  mine_title: 'My churches',
  mine_none_soon: 'no service in the next week',
  fav_label: 'Save to My churches',
  fav_save: '☆ save',
  fav_saved: '★ saved',
  fav_remove: 'Remove from My churches',
  fav_remove_short: 'Remove',
  holy_tomorrow: 'Tomorrow is the solemnity of',
  holy_today: 'Today is the solemnity of',
  holy_cta: 'services tomorrow',
  feast_title: '1 and 2 November',
  feast_pill_aria: 'All Saints and All Souls',
  mass_actions_aria: 'remind, add to calendar, invite',
  feast_none: 'The registry lists no service on this day — check with the parish.',
  no_geo_title: 'No location access',
  no_geo_body: "Location is only used to find the nearest churches — it's never sent anywhere.",
  geo_fail_unavailable:
    "Your phone's location services are off. Turn them on in phone settings (Location), then tap ",
  geo_fail_deadline:
    'The browser never got a response to the location permission dialog — it may not have appeared. Check that the browser is allowed to use location in your phone settings, then tap ',
  geo_fail_denied:
    'If you blocked it earlier, tap the lock icon next to the address bar → Permissions → Location → Allow, then tap ',
  no_geo_title_slow: 'Still getting your location',
  geo_fail_native_slow:
    "Your phone hasn't sent a location yet — the list will appear on its own when it does. You can also tap ",
  geo_fail_native_none:
    "Your phone couldn't determine a location. Check that location services are on, then tap ",
  geo_fail_native_denied:
    "The app isn't allowed to use your location. Allow it in your phone settings under Kam na mši (Location), then tap ",
  retry: 'try again',
  geo_fail_tail: '. Or search for a town or church:',
  geo_search_lead: 'Pick a town, or search for a town or church:',
  picking_title: 'A different town or church',
  nothing_nearby_title: 'Nothing nearby',
  data_error: "Couldn't load data. Please try again.",
  partial_data: "Some data couldn't be loaded — the list may be incomplete.",

  nearest_services: 'Nearest services',
  last_known_suffix: 'last known',
  last_known_solo: 'last known location',
  locating_suffix: ' · locating current…',
  from_location: 'from your location',
  change: 'change',
  my_location: 'my location',
  search_cta: 'search town or church…',
  map_loading: 'loading map…',
  map_offline: "Map needs a connection — tiles aren't stored on the device. The list works offline.",
  show_more: 'show more',
  empty_filtered: 'no services match this day and filters',
  empty_plain: 'no services nearby on this day',
  clear_filters: 'clear filters',

  footer_offline: 'offline — showing saved data',
  footer_updating: 'updating…',
  footer_asof_prefix: 'current as of',
  footer_free: 'free, no ads',
  footer_support: 'Support',
  footer_privacy: 'Privacy',
  footer_data: 'Data: registry',

  season_ordinary: 'ordinary time',
  season_advent: 'Advent',
  season_christmas: 'Christmas season',
  season_lent: 'Lent',
  season_easter: 'Easter season',

  day_now: 'now',
  day_today: 'today',
  day_tomorrow: 'tomorrow',
  day_sunday_full: 'sunday',
  day_group: 'Day',
  view_group: 'View',
  view_list: 'list',
  view_map: 'map',
  wheelchair_label: 'step-free access',
  row_route: 'route',
  row_web: 'web',
  day_filters_group: 'day and filters',
  rubric_when: 'when',
  anytime: 'anytime',
  around_word: 'around',
  around_prompt: 'custom time',
  around_time_aria: 'around time',
  band_past_title: 'already over today — switches to tomorrow',
  rubric_range: 'range',
  nearby_word: 'nearby',
  any_distance: 'any',
  rubric_what: 'what',
  filters_group_aria: 'Filters',
  filt_mass_only: 'masses only',
  filt_barrier_free: 'step-free access',
  filt_greek: 'Greek Catholic',
  greek_chip: 'Greek Catholic',
  lang_all: 'language: all',
  lang_select_aria: 'service language',
  close_filters_aria: 'close filters',
  filters_word: 'filters',
  done: 'done',
  clear_all: '✕',
  clear_all_aria: 'clear all',

  church_not_found_title: 'Church not found',
  church_not_found_body: "This link doesn't point to any church in the registry.",
  detail_route_back: 'Back to list',
  loading_ellipsis: 'loading…',
  back_to_list: '‹ back to list',
  city_title_suffix: 'mass today',

  search_label: 'Church or town',
  search_placeholder: 'e.g. Prague or St Vitus',
  search_results_aria: 'search results',
  search_none: 'Nothing found.',
  kind_town: 'town',

  map_aria: 'services map',
  map_no_match: 'nothing for your selection',
  map_nearest_prefix: ' — nearest: ',
  map_none_soon: 'no services in the coming days',
  map_open: 'open ›',
  map_more: 'more',

  nav_close_aria: 'close navigation',
  nav_rubric: 'navigate',
  close: 'close',

  schedule_title: 'Mass times',
  extras_title: 'Special services',
  confession_title: 'Confession',
  confession_diocese_source: 'from the diocesan confession service',
  parish_title: 'Parish',
  no_regular_services: 'The registry lists no regular services for this church.',
  last_verified: 'last verified',
  data_source_note: 'data from the ČBK registry',
  data_source_rest: 'the rest from the ČBK registry',
  detail_load_error: "Couldn't load the service schedule. Please try again.",
  detail_loading: 'loading schedule…',
  remind: 'remind me',
  add_calendar: 'add to calendar',
  invite: 'invite',
  invite_copied: 'invitation copied ✓',
  patron_label: 'patronal feast',
  remind_denied: 'enable notifications in Settings',
  remind_failed: "couldn't schedule it — try again",
  remind_none: 'no upcoming service',
  share: 'share',
  link_copied: 'link copied ✓',
  detail_navigate: 'route',
  now_paused: 'not currently held',
  detail_title_suffix: 'mass times',
  photo_credit_prefix: 'photo:',
  service_fallback: 'service',
  wd_mon: 'monday',
  wd_tue: 'tuesday',
  wd_wed: 'wednesday',
  wd_thu: 'thursday',
  wd_fri: 'friday',
  wd_sat: 'saturday',

  ellis_very: "I'd miss it a lot",
  ellis_somewhat: "I'd miss it a little",
  ellis_not: "I wouldn't miss it",
  feedback_thanks: "Thanks, we got your feedback. We'll check a schedule correction against the parish's website and fix it in the app.",
  feedback_cta: 'Found a mistake in the schedule? Let us know',
  feedback_intro:
    "What's missing? What's wrong? We check a schedule correction against the parish's website and fix it in the app; anything else goes straight to the author.",
  feedback_rubric: 'If this app disappeared tomorrow…',
  feedback_placeholder: 'Write anything (optional)…',
  feedback_aria: 'Feedback',
  feedback_close: 'Close',
  feedback_send: 'Send',

  fb_card_aria: 'Were you at this Mass?',
  fb_attended_q: 'Were you at this Mass?',
  fb_yes: 'Yes, I was',
  fb_not_now: 'Not now',
  fb_never: "Don't ask",
  fb_chips_intro: 'What were you glad of? (optional)',
  fb_suggest_link: 'suggest a tag',
  fb_suggest_placeholder: 'Your tag',
  fb_suggest_note: 'Not published — it helps grow the set of tags.',
  fb_save: 'Save',
  fb_saved: 'Thank you. Recorded for other pilgrims.',
  fb_church_often: 'Pilgrims here often mention',
  fb_mass_diverges: 'at this Mass, pilgrims also mention',
  fb_filter_group: 'Pilgrim witness',
  fb_filter_hint: 'Show only Masses where pilgrims mention:',
  fb_list_mark_aria: 'pilgrim witness',
  fb_map_legend: 'pilgrim witness',
  map_legend_match: 'matches your choice',
  map_legend_otherday: 'another day',
  map_legend_nonmass: 'not a Mass (rosary, adoration…)',
  map_otherday_hide: 'hide services on another day',
  map_otherday_hide_short: 'hide',
  map_otherday_show_short: 'show',
  map_today_still: 'Still today',
  map_outside_time: 'outside the chosen time',
  map_outside_choice: 'outside your choice',
  map_otherday_show: 'show services on another day',
  detail_parish_web: 'Parish website',

  intro_rubric: 'welcome',
  intro_rubric_more: 'guide',
  intro_skip: 'Skip',
  intro_next: 'Next',
  intro_done: 'Close',
  intro_dismiss_aria: 'Close the guide',
  intro_help: 'help',
  intro_card1_title: 'Find a Mass nearby',
  intro_card1_body:
    'The app opens to services near you. The list shows the soonest first; on the map, the Mass time itself is the marker.',
  intro_chip_title: 'Coloured or grey chip',
  intro_chip_body:
    'A coloured time chip is a Mass that matches your choice (day, time, filters) — you can still make it. A grey chip with a weekday (e.g. “Tue 15:00”) is a matching Mass on another day.',
  intro_card2_title: 'List and map',
  intro_card2_body: 'Switch between the list and the map with the toggle at the top.',
  intro_card3_title: 'Colour of the day',
  intro_card3_body:
    "The app wears the Church's colour of the day: green in Ordinary Time, white and gold on feasts and in Eastertide, violet in Advent and Lent, red for martyrs and on Palm Sunday.",
  intro_card4_title: 'Verify at the parish',
  intro_card4_body:
    'Times come from the ČBK registry. Verify them on the parish website before you go.',
}

export function t(k: Key): string {
  return (lang() === 'cs' ? cs : en)[k]
}

// ---- small helpers for strings that don't fit a flat dict (interpolation,
// Czech grammatical plurals) ----

/** "3 kostely" / "3 churches" — Czech plural (1 / 2–4 / 5+), English regular. */
export function churchCount(n: number): string {
  if (lang() === 'cs') {
    const word = n === 1 ? 'kostel' : n < 5 ? 'kostely' : 'kostelů'
    return `${n} ${word}`
  }
  return `${n} ${n === 1 ? 'church' : 'churches'}`
}

/** "filtry (2)" / "filters (2)", or the bare word when nothing is active. */
export function filtersLabel(n: number): string {
  return n ? `${t('filters_word')} (${n})` : t('filters_word')
}

/** "kolem 18:00" / "around 18:00" — the "kdy" pill when a custom time is set. */
export function aroundLabel(cas: string): string {
  return `${t('around_word')} ${cas}`
}

/** "< 5 km" — the "okruh" pill/sheet distance options (same in both langs;
 * "do 5 km"/"within 5 km" made the pill row overflow on 375px). */
export function withinKmLabel(km: number): string {
  return `< ${km} km`
}

/** "Do 30 km od obce Brno není…" / "No services within 30 km of Brno…" —
 * the "nothing nearby" explanation, with or without a named place. */
export function nothingNearbyBody(km: number, place: string | null): string {
  if (lang() === 'cs') {
    const where = place ? `obce ${place}` : 'vaší polohy'
    return `Do ${km} km od ${where} není v rejstříku žádná bohoslužba. Zkuste jinou obec.`
  }
  const where = place ?? 'your location'
  return `No services within ${km} km of ${where} in the registry. Try another town.`
}

/** Web: the reminder is a one-off calendar event carrying an alert. */
export function reminderCalendarMsg(min: number): string {
  return lang() === 'cs'
    ? `✓ událost s upozorněním ${min} min předem — otevřete ji v kalendáři`
    : `✓ event with an alert ${min} min before — open it in your calendar`
}

/** "✓ připomeneme 30 min předem" / "✓ we'll remind you 30 min before". */
export function reminderScheduledMsg(min: number): string {
  return lang() === 'cs' ? `✓ připomeneme ${min} min předem` : `✓ we'll remind you ${min} min before`
}

/** Season-window advisory: one banner over the list (and in the route sheet)
 * during the windows when parishes actually shuffle schedules. */
export function verifyBanner(season: 'summer' | 'advent' | 'christmas' | 'lent' | 'easter'): string {
  if (lang() === 'cs') {
    const when = {
      summer: 'O letních prázdninách',
      advent: 'V adventu',
      christmas: 'O Vánocích',
      lent: 'V postní době',
      easter: 'O Velikonocích',
    }[season]
    return `${when} se časy bohoslužeb často mění — ověřte si je prosím na webu farnosti.`
  }
  const when = {
    summer: 'During summer holidays',
    advent: 'During Advent',
    christmas: 'Around Christmas',
    lent: 'During Lent',
    easter: 'Around Easter',
  }[season]
  return `${when}, mass times often change — please verify on the parish website.`
}

/** The detail's verify-before-you-go warning for a stale registry entry. */
export function staleWarning(dateStr: string): string {
  return lang() === 'cs'
    ? `Rozpis byl naposledy ověřen ${dateStr} — před cestou si ho ověřte u farnosti.`
    : `This schedule was last verified ${dateStr} — check with the parish before you go.`
}

/** The local notification's title — "Mše sv. za 30 min" / "Mše sv. in 30 min".
 * The service type stays registry-Czech (it's data); the phrasing localizes. */
export function reminderTitle(type: string, min: number): string {
  const cap = `${type.charAt(0).toUpperCase()}${type.slice(1)}`
  return lang() === 'cs' ? `${cap} za ${min} min` : `${cap} in ${min} min`
}

const LANG_LABEL_EN: Record<string, string> = {
  'česky': 'Czech',
  'latinsky': 'Latin',
  'latinsky (tridentská)': 'Latin (Tridentine)',
  'anglicky': 'English',
  'italsky': 'Italian',
  'španělsky': 'Spanish',
  'francouzsky': 'French',
  'filipínsky': 'Filipino',
  'maďarsky': 'Hungarian',
  'polsky': 'Polish',
  'vietnamsky': 'Vietnamese',
  'německy': 'German',
  'ukrajinsky': 'Ukrainian',
  'církevněslovansky': 'Church Slavonic',
  'slovensky': 'Slovak',
}

/** "potvrdilo N poutníků" / "confirmed by N pilgrims" — the witness count on
 * the detail page. Czech verb+noun agreement (1 / 2–4 / 5+). */
export function confirmedByPilgrims(n: number): string {
  if (lang() === 'cs') {
    if (n === 1) return 'potvrdil 1 poutník'
    if (n >= 2 && n <= 4) return `potvrdili ${n} poutníci`
    return `potvrdilo ${n} poutníků`
  }
  return `confirmed by ${n} pilgrim${n === 1 ? '' : 's'}`
}

/** "V tomto kostele N poutníků často zmiňuje" / "N pilgrims here often mention"
 * — the church-witness intro on the detail page, with the count folded into the
 * one sentence the pills follow. Czech subject+verb agreement (1 / 2–4 / 5+). */
export function churchWitnessIntro(n: number): string {
  if (lang() === 'cs') {
    if (n === 1) return 'V tomto kostele 1 poutník často zmiňuje'
    if (n >= 2 && n <= 4) return `V tomto kostele ${n} poutníci často zmiňují`
    return `V tomto kostele ${n} poutníků často zmiňuje`
  }
  return `${n} pilgrim${n === 1 ? '' : 's'} here often mention${n === 1 ? 's' : ''}`
}

/** Display name for a normalized Czech language adverb ("latinsky" →
 * "Latin"). Czech UI keeps the adverb as-is; English maps known values and
 * falls back to the raw adverb for anything not in the table. */
export function langLabel(l: string): string {
  if (lang() === 'cs') return l
  return LANG_LABEL_EN[l] ?? l
}
