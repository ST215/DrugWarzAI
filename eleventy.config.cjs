module.exports = function (eleventyConfig) {
  // Passthrough copy — game assets served as-is
  eleventyConfig.addPassthroughCopy({ 'dist/js': 'js' });
  // tsc --watch writes compiled game JS to dist/ during `bun run dev`. dist/ is
  // gitignored, and Eleventy skips gitignored paths when watching unless told not to.
  eleventyConfig.setUseGitIgnore(false);
  eleventyConfig.addWatchTarget('./dist/js/');
  // The screenshot e2e test writes blog images; don't live-reload the pages under test
  eleventyConfig.watchIgnores.add('assets/blog/**');
  eleventyConfig.watchIgnores.add('test-results/**');
  eleventyConfig.addPassthroughCopy('css');
  eleventyConfig.addPassthroughCopy('assets');
  // Cloudflare Pages uploads skip any node_modules folder, so ship the bundle under /vendor
  eleventyConfig.addPassthroughCopy({ 'node_modules/animejs/dist/bundles/anime.esm.min.js': 'vendor/anime.esm.min.js' });
  eleventyConfig.addPassthroughCopy({ 'src/_data/i18n': 'src/_data/i18n' });

  // Date filter for sitemap
  eleventyConfig.addFilter('date', function (value, format) {
    const d = value ? new Date(value) : new Date();
    if (format === 'Y-MM-DD') {
      return d.toISOString().split('T')[0];
    }
    if (format === 'Y') {
      return d.getFullYear().toString();
    }
    return d.toISOString();
  });

  // i18n filter for templates
  eleventyConfig.addFilter('i18n', function (key) {
    const lang = this.ctx?.lang || 'en';
    try {
      const strings = require(`./src/_data/i18n/${lang}.json`);
      return strings[key] || key;
    } catch {
      return key;
    }
  });

  // Human-readable date filter for blog posts
  eleventyConfig.addFilter('dateReadable', function (value) {
    const d = value ? new Date(value) : new Date();
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  });

  // Blog collection sorted by date descending
  eleventyConfig.addCollection('blog', function (collectionApi) {
    return collectionApi.getFilteredByGlob('src/blog/*.md').sort((a, b) => b.date - a.date);
  });

  // Shortcode for i18n
  eleventyConfig.addShortcode('t', function (key) {
    const lang = this.ctx?.lang || 'en';
    try {
      const strings = require(`./src/_data/i18n/${lang}.json`);
      return strings[key] || key;
    } catch {
      return key;
    }
  });

  return {
    dir: {
      input: 'src',
      output: '_site',
      includes: '_includes',
      data: '_data',
    },
    templateFormats: ['njk', 'md', 'html'],
    htmlTemplateEngine: 'njk',
    markdownTemplateEngine: 'njk',
  };
};
