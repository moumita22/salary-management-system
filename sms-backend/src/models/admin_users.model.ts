import { BaseModel } from './base.model.js';
import type { AdminUser, QueryParam } from '../types/index.js';

const ADMIN_USER_COLUMNS = ['id', 'username', 'password_hash', 'full_name', 'role', 'created_at'];

export class AdminUserModel extends BaseModel<AdminUser> {
  constructor() {
    super('admin_users', 'id', ADMIN_USER_COLUMNS);
  }

  /**
   * Find an admin/HR user by username (case-insensitive)
   */
  async findByUsername(username: string): Promise<AdminUser | null> {
    const sql = `SELECT * FROM "${this.tableName}" WHERE LOWER(username) = LOWER($1) LIMIT 1`;
    const rows = await this.raw<AdminUser>(sql, [username.trim() as QueryParam]);
    return rows[0] ?? null;
  }
}

export const adminUserModel = new AdminUserModel();
