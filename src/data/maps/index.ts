import { globalAndAmericasMaps } from './maps-global-americas';
import { europeMaps } from './maps-europe';
import { africaAndMiddleEastMaps } from './maps-africa-me';
import { asiaAndOceaniaMaps } from './maps-asia-oceania';
import { nationalAndAncientMaps } from './maps-national-ancient';
import type { MapDefinition } from './types';

export * from './types';

export const ALL_MAPS: MapDefinition[] = [
  ...globalAndAmericasMaps,
  ...europeMaps,
  ...africaAndMiddleEastMaps,
  ...asiaAndOceaniaMaps,
  ...nationalAndAncientMaps,
].sort((a, b) => a.order - b.order);

export const MAP_BY_ID: Record<string, MapDefinition> = Object.fromEntries(
  ALL_MAPS.map((m) => [m.id, m]),
);

export const DEFAULT_MAP_ID = 'global-powers';

export function getMapById(mapId: string): MapDefinition {
  return MAP_BY_ID[mapId] ?? MAP_BY_ID[DEFAULT_MAP_ID];
}
