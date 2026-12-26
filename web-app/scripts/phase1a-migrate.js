#!/usr/bin/env node
/**
 * Phase 1A reviewed migration script (NOT run automatically).
 *
 * Purpose:
 *   1. Lock the `service_requests` collection to server-only access.
 *   2. Strip legacy broad document permissions from existing service requests.
 *   3. Bootstrap `organizations` rows for existing garages (type: garage,
 *      sourceId: garages.$id) with server-generated IDs.
 *   4. Bootstrap `org_memberships` rows from existing garage owners and
 *      profiles so existing garage staff keep access through the new policy.
 *
 * Safety:
 *   - Dry-run by default. Pass --apply to make changes.
 *   - Prints no emails, names, API keys, or user tokens.
 *   - Existing memberships (including revoked ones) are never resurrected.
 *   - Does not modify .env files, code, or production data unless --apply is
 *     explicitly provided with valid server credentials.
 *
 * Prerequisites:
 *   Run the updated `npm run setup:db` first so organizations, org_memberships,
 *   service_request_events and audit_events exist.
 *
 * Required env:
 *   APPWRITE_PROJECT_ID, APPWRITE_API_KEY
 * Optional env:
 *   APPWRITE_ENDPOINT, APPWRITE_DATABASE_ID
 */

import { Client, Databases, ID, Query } from 'node-appwrite';

const APPLY = process.argv.includes('--apply');
const endpoint = (
  process.env.APPWRITE_ENDPOINT ||
  process.env.VITE_APPWRITE_ENDPOINT ||
  'https://fra.cloud.appwrite.io/v1'
).trim();
const projectId = (
  process.env.APPWRITE_PROJECT_ID ||
  process.env.VITE_APPWRITE_PROJECT_ID ||
  ''
).trim();
const apiKey = (
  process.env.APPWRITE_API_KEY ||
  process.env.AUTOFIX_APPWRITE_API_KEY ||
  ''
).trim();
const databaseId = (
  process.env.APPWRITE_DATABASE_ID ||
  process.env.VITE_APPWRITE_DATABASE_ID ||
  'autofix-ai-db'
).trim();

const REQUIRED_COLLECTIONS = [
  'service_requests',
  'garages',
  'profiles',
  'organizations',
  'org_memberships',
  'service_request_events',
  'audit_events',
];

function fail(message) {
  console.error(`Migration blocked: ${message}`);
  process.exitCode = 1;
}

if (!projectId || !apiKey) {
  fail('set APPWRITE_PROJECT_ID and APPWRITE_API_KEY before running.');
} else {
  const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
  const databases = new Databases(client);

  async function listAll(collectionId, queries = []) {
    const documents = [];
    let offset = 0;
    const pageSize = 100;
    for (;;) {
      const result = await databases.listDocuments(databaseId, collectionId, [
        ...queries,
        Query.limit(pageSize),
        Query.offset(offset),
      ]);
      documents.push(...result.documents);
      offset += result.documents.length;
      if (result.documents.length === 0 || documents.length >= result.total) break;
    }
    return documents;
  }

  function normalizedStatus(value) {
    const status = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (['suspended', 'disabled', 'revoked', 'inactive'].includes(status)) return 'revoked';
    return 'active';
  }

  function orgStatusForGarage(garage) {
    const status = typeof garage.status === 'string' ? garage.status.trim().toLowerCase() : '';
    return ['suspended', 'disabled', 'inactive'].includes(status) ? 'suspended' : 'active';
  }

  async function main() {
    console.log(`AutoFix Phase 1A migration (${APPLY ? 'APPLY' : 'DRY RUN'})`);
    console.log(`  Database: ${databaseId}`);

    // Verify collections exist before planning any changes.
    for (const collectionId of REQUIRED_COLLECTIONS) {
      try {
        await databases.getCollection(databaseId, collectionId);
      } catch (error) {
        if (error?.code === 404) {
          fail(
            `collection "${collectionId}" was not found. Run the updated setup-db.js first.`,
          );
          return;
        }
        throw error;
      }
    }

    // 1. Collection permissions.
    const requestsCollection = await databases.getCollection(databaseId, 'service_requests');
    const requestsCollectionLocked =
      Array.isArray(requestsCollection.$permissions) &&
      requestsCollection.$permissions.length === 0 &&
      requestsCollection.documentSecurity === true;
    if (!requestsCollectionLocked) {
      console.log('Plan: lock service_requests collection permissions to [] (server-only).');
      if (APPLY) {
        await databases.updateCollection(
          databaseId,
          requestsCollection.$id,
          requestsCollection.name,
          [],
          true,
          requestsCollection.enabled,
        );
        console.log('Applied: service_requests collection permissions locked.');
      }
    } else {
      console.log('OK: service_requests collection already server-only.');
    }

    // 2. Strip legacy document-level permissions.
    const requests = await listAll('service_requests');
    const exposedRequests = requests.filter(
      (document) => Array.isArray(document.$permissions) && document.$permissions.length > 0,
    );
    console.log(
      `Plan: strip document permissions from ${exposedRequests.length} of ${requests.length} service request document(s).`,
    );
    if (exposedRequests.length > 0) {
      for (const document of exposedRequests) {
        console.log(`  - service_request ${document.$id}`);
        if (APPLY) {
          await databases.updateDocument(databaseId, 'service_requests', document.$id, {}, []);
        }
      }
      if (APPLY) console.log('Applied: legacy document permissions removed.');
    }

    // 3. Bootstrap organizations and memberships from existing garages/profiles.
    const [garages, profiles, existingOrganizations, existingMemberships] = await Promise.all([
      listAll('garages'),
      listAll('profiles'),
      listAll('organizations'),
      listAll('org_memberships'),
    ]);

    const organizationsByGarage = new Map();
    for (const organization of existingOrganizations) {
      if (organization.type === 'garage' && typeof organization.sourceId === 'string') {
        organizationsByGarage.set(organization.sourceId, organization);
      }
    }
    const membershipKeys = new Set(
      existingMemberships.map(
        (membership) => `${membership.orgId}|${membership.userId}|${membership.role}`,
      ),
    );

    const now = new Date().toISOString();
    let plannedOrganizations = 0;
    let plannedMemberships = 0;
    let createdOrganizations = 0;
    let createdMemberships = 0;

    for (const garage of garages) {
      let organization = organizationsByGarage.get(garage.$id);
      if (!organization) {
        const newOrganization = {
          name: typeof garage.name === 'string' && garage.name.trim() ? garage.name.trim() : garage.$id,
          type: 'garage',
          status: orgStatusForGarage(garage),
          sourceId: garage.$id,
          createdAt: now,
        };
        plannedOrganizations += 1;
        console.log(`  + organization for garage ${garage.$id} (${newOrganization.status})`);
        if (APPLY) {
          const created = await databases.createDocument(
            databaseId,
            'organizations',
            ID.unique(),
            newOrganization,
            [],
          );
          organization = created;
          organizationsByGarage.set(garage.$id, organization);
          createdOrganizations += 1;
        } else {
          // Dry-run placeholder key so membership plans stay deduplicated.
          organization = { $id: `planned:${garage.$id}`, sourceId: garage.$id };
          organizationsByGarage.set(garage.$id, organization);
        }
      }

      const desired = new Map();
      const addDesired = (userId, role, status) => {
        if (typeof userId !== 'string' || !userId.trim()) return;
        const key = `${userId}|${role}`;
        if (!desired.has(key)) {
          desired.set(key, { userId: userId.trim(), role, status });
        }
      };

      if (typeof garage.ownerId === 'string' && garage.ownerId.trim()) {
        const ownerProfile = profiles.find((profile) => profile.userId === garage.ownerId.trim());
        addDesired(
          garage.ownerId,
          'garage_owner',
          ownerProfile ? normalizedStatus(ownerProfile.status) : 'active',
        );
      }
      for (const profile of profiles) {
        if (profile.garageId !== garage.$id || typeof profile.userId !== 'string') continue;
        if (profile.role === 'garage_admin' || profile.role === 'garage_owner') {
          addDesired(profile.userId, 'garage_owner', normalizedStatus(profile.status));
        } else if (profile.role === 'mechanic') {
          addDesired(profile.userId, 'mechanic', normalizedStatus(profile.status));
        }
      }

      for (const item of desired.values()) {
        const key = `${organization.$id}|${item.userId}|${item.role}`;
        if (membershipKeys.has(key)) continue;
        membershipKeys.add(key);
        plannedMemberships += 1;
        console.log(
          `  + membership (${item.role}, ${item.status}) for garage ${garage.$id}, user ${item.userId}`,
        );
        if (APPLY) {
          await databases.createDocument(
            databaseId,
            'org_memberships',
            ID.unique(),
            {
              userId: item.userId,
              orgId: organization.$id,
              role: item.role,
              status: item.status,
              createdAt: now,
              updatedAt: now,
            },
            [],
          );
          createdMemberships += 1;
        }
      }
    }

    console.log('\nSummary:');
    console.log(`  Organizations planned: ${plannedOrganizations}, created: ${createdOrganizations}`);
    console.log(`  Memberships planned:   ${plannedMemberships}, created: ${createdMemberships}`);
    console.log(
      APPLY
        ? 'Migration applied. Verify access with the Platform API tests and a manual browser check.'
        : 'Dry run complete. No changes were made. Re-run with --apply to apply.',
    );
  }

  main().catch((error) => {
    console.error('Migration failed:', error?.message || error);
    process.exitCode = 1;
  });
}
