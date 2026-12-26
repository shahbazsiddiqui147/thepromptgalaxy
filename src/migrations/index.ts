import * as migration_20261213_185834_baseline from './20261213_185834_baseline';
import * as migration_20261213_185847_add_content_rating_and_published_at from './20261213_185847_add_content_rating_and_published_at';
import * as migration_20261226_212104_add_reference_image from './20261226_212104_add_reference_image';

export const migrations = [
  {
    up: migration_20261213_185834_baseline.up,
    down: migration_20261213_185834_baseline.down,
    name: '20261213_185834_baseline',
  },
  {
    up: migration_20261213_185847_add_content_rating_and_published_at.up,
    down: migration_20261213_185847_add_content_rating_and_published_at.down,
    name: '20261213_185847_add_content_rating_and_published_at',
  },
  {
    up: migration_20261226_212104_add_reference_image.up,
    down: migration_20261226_212104_add_reference_image.down,
    name: '20261226_212104_add_reference_image'
  },
];
