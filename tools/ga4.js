// Inlined by the docs build with this page's fixed public metadata.
(() => {
  const id = 'G-R7C8CHD45C';
  const { canonical, title } = document.currentScript.dataset;
  if (location.origin + location.pathname !== canonical || window[`ga-disable-${id}`]) return;

  let referrer = '';
  if (/^https?:\/\//.test(document.referrer)) {
    const url = new URL(document.referrer);
    if (![location.origin, 'https://2lab.ai'].includes(url.origin)) {
      referrer = url.origin;
    }
  }

  const page = { page_location: canonical, page_title: title, page_referrer: referrer };
  window.dataLayer ||= [];
  window.gtag ||= function gtag() {
    // biome-ignore lint/complexity/noArguments: gtag consumes an Arguments object for each command.
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('set', page);
  window.gtag('config', id, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  window.gtag('event', 'page_view', { ...page, send_to: id });

  const script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.appendChild(script);
})();
