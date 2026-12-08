# Themes

The explorer reads only the `--je-*` custom properties defined in `src/tokens.css`.
To apply a design system, write a CSS file that sets those properties from your
system's tokens, for example:

```css
:root {
  --je-font: var(--ds-font-body);
  --je-bg: var(--ds-color-canvas);
  --je-accent: var(--ds-color-brand);
}
```

Load it after `tokens.css`: `journey-explorer serve journeys.json --theme my-theme.css`,
or `?theme=my-theme.css` when serving `index.html` yourself.
