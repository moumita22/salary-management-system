import { Request, Response } from 'express';
import { employeeService } from '../services/employee.service.js';
import { formatErrorResponse } from '../types/index.js';
import { resolvePayPeriod } from '../utils/index.js';

export const getEmployees = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      page = '1',
      limit = '25',
      countryCode,
      level,
      search,
      status,
      sortField,
      sortOrder,
      allEmployees,
    } = req.query;

    const { month, year } = resolvePayPeriod(
      typeof req.query.month === 'string' ? req.query.month : undefined,
      typeof req.query.year === 'string' ? req.query.year : undefined
    );

    const rawDeptId = typeof req.query.departmentId === 'string' ? req.query.departmentId.trim() : undefined;
    const rawDeptCode = typeof req.query.departmentCode === 'string' ? req.query.departmentCode.trim() : undefined;

    let parsedDeptId: number | undefined;
    let parsedDeptCode: string | undefined = rawDeptCode;

    if (rawDeptId) {
      if (/^\d+$/.test(rawDeptId)) {
        parsedDeptId = parseInt(rawDeptId, 10);
      } else if (!parsedDeptCode) {
        parsedDeptCode = rawDeptId;
      }
    }

    const result = await employeeService.getDirectoryPaginated({
      page: parseInt(String(page), 10) || 1,
      limit: parseInt(String(limit), 10) || 25,
      departmentId: parsedDeptId,
      departmentCode: parsedDeptCode,
      countryCode: countryCode ? String(countryCode) : undefined,
      level: level ? String(level) : undefined,
      search: search ? String(search) : undefined,
      status: status ? String(status) : undefined,
      month,
      year,
      sortField: sortField ? String(sortField) : undefined,
      sortOrder: sortOrder === 'DESC' ? 'DESC' : 'ASC',
      ignoreCycleDates: allEmployees === 'true' || allEmployees === '1',
    });

    res.json(result);
  } catch (error: unknown) {
    const { status, body } = formatErrorResponse(error, 500, 'EmployeeFetchError');
    res.status(status).json(body);
  }
};

export const getExitingEmployees = async (req: Request, res: Response): Promise<void> => {
  try {
    const { month, year } = resolvePayPeriod(
      typeof req.query.month === 'string' ? req.query.month : undefined,
      typeof req.query.year === 'string' ? req.query.year : undefined
    );
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : undefined;
    const exits = await employeeService.getExitingEmployees(month, year, statusFilter);
    res.json(exits);
  } catch (error: unknown) {
    const { status, body } = formatErrorResponse(error, 500, 'ExitFetchError');
    res.status(status).json(body);
  }
};

export const getEmployeeById = async (req: Request, res: Response): Promise<void> => {
  try {
    const emp = await employeeService.getEmployeeById(Number(req.params.id));
    if (!emp) {
      const { status, body } = formatErrorResponse(
        new Error(`Employee ${req.params.id} not found`),
        404,
        'EmployeeNotFoundError'
      );
      res.status(status).json(body);
      return;
    }
    res.json(emp);
  } catch (error: unknown) {
    const { status, body } = formatErrorResponse(error, 500, 'EmployeeFetchError');
    res.status(status).json(body);
  }
};

export const getEmployeeByCode = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawCode = Array.isArray(req.params.code) ? req.params.code[0] : req.params.code;
    const emp = await employeeService.getEmployeeByCode(rawCode ?? '');
    if (!emp) {
      const { status, body } = formatErrorResponse(
        new Error(`Employee code '${rawCode ?? ''}' not found`),
        404,
        'EmployeeNotFoundError'
      );
      res.status(status).json(body);
      return;
    }
    res.json(emp);
  } catch (error: unknown) {
    const { status, body } = formatErrorResponse(error, 500, 'EmployeeFetchError');
    res.status(status).json(body);
  }
};

export const createEmployee = async (req: Request, res: Response): Promise<void> => {
  try {
    const newEmployee = await employeeService.createEmployee(req.body);
    res.status(201).json({
      success: true,
      message: 'Employee created successfully',
      employee: newEmployee,
    });
  } catch (error: unknown) {
    const { status, body } = formatErrorResponse(error, 400, 'EmployeeCreationError');
    res.status(status).json(body);
  }
};

export const updateEmployee = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const updated = await employeeService.updateEmployee(id, req.body);
    res.json({
      success: true,
      message: 'Employee updated successfully',
      employee: updated,
    });
  } catch (error: unknown) {
    const { status, body } = formatErrorResponse(error, 400, 'EmployeeUpdateError');
    res.status(status).json(body);
  }
};
