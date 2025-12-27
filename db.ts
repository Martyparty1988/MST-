import Dexie, { type Table as DexieTable } from 'dexie';
import { Project, Table, TeamMember, AttendanceRecord, AccessLog, UserProfile } from './types';

export class MSTDatabase extends Dexie {
  projects!: DexieTable<Project, string>;
  projectTables!: DexieTable<Table, string>; // Renamed from 'tables' to avoid conflict
  team!: DexieTable<TeamMember, string>;
  attendance!: DexieTable<AttendanceRecord, string>;
  logs!: DexieTable<AccessLog, number>;
  users!: DexieTable<UserProfile, string>;

  constructor() {
    super('MST_DB');
    // Bump version to 11 to ensure schema integrity and index validity
    (this as any).version(11).stores({
      projects: 'id, lastSynced',
      projectTables: 'id, projectId, status, completedBy',
      team: 'id, name, email, currentProjectId, isActive',
      attendance: 'id, memberId, date, synced',
      logs: '++id, timestamp, action',
      users: 'id, email, role'
    });
  }
}

export const db = new MSTDatabase();