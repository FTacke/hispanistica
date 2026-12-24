/** Address of an overview page with a filter applied; the pages read the same parameters (several topics: any of them). */
export interface Filter { topic?: string[]; type?: string; project?: string }

export function filterUrl(path: '/publications/' | '/talks/' | '/notes/', f: Filter): string {
  const q = [
    f.topic?.length && `topic=${f.topic.map(encodeURIComponent).join(',')}`,
    f.type && `type=${encodeURIComponent(f.type)}`,
    f.project && `project=${encodeURIComponent(f.project)}`
  ].filter(Boolean).join('&');
  return path + (q && `?${q}`);
}
