export const singularPlural = (total, singular, plural = singular + 's') =>
  total === 1 ? singular : plural;
