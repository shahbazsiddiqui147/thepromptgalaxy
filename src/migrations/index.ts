import * as migration_20261213_185834_baseline from './20261213_185834_baseline';
import * as migration_20261213_185847_add_content_rating_and_published_at from './20261213_185847_add_content_rating_and_published_at';

export const migrations = [
  {
    up: migration_20261213_185834_baseline.up,
    down: migration_20261213_185834_baseline.down,
    name: '20261213_185834_baseline',
  },
  {
    up: migration_20261213_185847_add_content_rating_and_published_at.up,
    down: migration_20261213_185847_add_content_rating_and_published_at.down,
    name: '20261213_185847_add_content_rating_and_published_at'
  },
];
