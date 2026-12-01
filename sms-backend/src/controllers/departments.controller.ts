import { Request, Response } from 'express';
import { departmentService } from '../services/department.service.js';
import { AppError, formatErrorResponse } from '../types/index.js';

export const getDepartments = async (req: Request, res: Response): Promise<void> => {
  try {
    const departments = await departmentService.getAllWithHeadcount();
    res.json(departments);
  } catch (error: unknown) {
    const { status, body } = formatErrorResponse(error, 500, 'DepartmentFetchError');
    res.status(status).json(body);
  }
};

/**
 * Fetch department by integer Primary Key (e.g. /departments/1)
 */
export const getDepartmentById = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawId = req.params.id;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      const { status, body } = formatErrorResponse(
        new AppError(`Invalid department ID '${rawId}'. Must be a positive integer. To lookup by code, use /departments/code/:code`, 400, 'ValidationError'),
        400,
        'ValidationError'
      );
      res.status(status).json(body);
      return;
    }

    const dept = await departmentService.getById(id);
    if (!dept) {
      const { status, body } = formatErrorResponse(
        new AppError(`Department with ID '${id}' not found`, 404, 'DepartmentNotFoundError'),
        404,
        'DepartmentNotFoundError'
      );
      res.status(status).json(body);
      return;
    }
    res.json(dept);
  } catch (error: unknown) {
    const { status, body } = formatErrorResponse(error, 500, 'DepartmentFetchError');
    res.status(status).json(body);
  }
};

/**
 * Fetch department by unique business Code (e.g. /departments/code/DEP-01)
 */
export const getDepartmentByCode = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawCode = Array.isArray(req.params.code) ? req.params.code[0] : req.params.code;
    const code = rawCode?.trim();
    if (!code) {
      const { status, body } = formatErrorResponse(
        new AppError('Department code is required', 400, 'ValidationError'),
        400,
        'ValidationError'
      );
      res.status(status).json(body);
      return;
    }

    const dept = await departmentService.getByCode(code);
    if (!dept) {
      const { status, body } = formatErrorResponse(
        new AppError(`Department with code '${code}' not found`, 404, 'DepartmentNotFoundError'),
        404,
        'DepartmentNotFoundError'
      );
      res.status(status).json(body);
      return;
    }
    res.json(dept);
  } catch (error: unknown) {
    const { status, body } = formatErrorResponse(error, 500, 'DepartmentFetchError');
    res.status(status).json(body);
  }
};
