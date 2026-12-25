export interface CollectionDefinitionAttribute {
  key: string;
  size?: number;
  type?: string;
  array?: boolean;
}

export interface CollectionDefinition {
  id: string;
  name: string;
  permissions: string[];
  documentSecurity: boolean;
  attributes: CollectionDefinitionAttribute[];
}

export const COLLECTIONS: CollectionDefinition[];
