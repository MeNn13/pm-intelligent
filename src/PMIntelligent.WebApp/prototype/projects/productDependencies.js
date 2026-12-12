export function isFinalProduct(product, projects) {
  return !projects.some((candidate) => candidate.dependsOn?.includes(product.repositoryUrl));
}
