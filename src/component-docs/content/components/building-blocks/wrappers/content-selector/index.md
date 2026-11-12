---
title: Content Selector
overview: Tabs that switch between content panels. Navigation can sit at the top or the start; top tabs can center or start-align and wrap.
slots:
  - title: default
    description: The tab items inside the selector.
    child_component:
      props:
        - title
        - contentSections/slot

examples:
  - title: 'Navigation Position'
    slugs:
      - navigation-position-top
      - navigation-position-start
    size: lg
  - title: 'Navigation Alignment'
    slugs:
      - navigation-alignment-start
    size: lg
  - title: 'Icon Colors'
    slugs:
      - icon-colors
    size: lg
---
