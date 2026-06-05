export const APP_NAMESPACE_ROOT = ['apps', 'app2'];

export const buildAppNamespaceSegments = (...segments) => [...APP_NAMESPACE_ROOT, ...segments];

export const buildAppNamespacePath = (...segments) => buildAppNamespaceSegments(...segments).join('/');

