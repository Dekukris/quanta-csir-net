/** Facts used on more than one page. A new app is a new entry in `apps`, with a page in pages/. One with `art` shows a picture and links straight to the app. */
export const site = {
  name: 'ZeroMoon Labs',
  url: 'https://zeromoonlabs.in',
  email: 'zeromoonlabs@gmail.com',
  updated: '30 December 2026',
};

export const apps = [
  {
    id: 'crayonpdf',
    name: 'CrayonPDF',
    url: 'https://crayonpdf.zeromoonlabs.in/',
    icon: '/img/crayonpdf.svg',
    tag: 'Free, secure, no ads',
    about: 'Read, edit, sign, scan, merge and convert PDFs. The work happens on your own phone or computer, and your files aren’t uploaded.',
  },
  {
    id: 'quanta',
    name: 'Quanta',
    url: 'https://quanta.zeromoonlabs.in/',
    art: 'art/quanta.svg',
    tag: 'Free, no account',
    about: 'CSIR-NET Physics in 99 topics, with explanations, moving demonstrations, formula cards and a full mock test.',
  },
];
