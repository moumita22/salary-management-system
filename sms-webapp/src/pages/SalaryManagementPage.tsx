import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Header,
  DepartmentPills,
  FilterToolbar,
  EmployeeTable,
  SettlementView,
  Pagination,
  PayslipModal,
  SalaryEditModal,
  GenerateConfirmModal,
  DisburseConfirmModal,
  ErrorModal,
} from '../components/index.js';
import {
  getDepartments,
  getEmployees,
  getExitingEmployees,
  generateMonthlyPayroll,
  disbursePayroll,
  updateEmployeeSalary,
  generateSettlement,
  disburseSettlement,
  getSalaryMetrics,
  ApiError,
} from '../services/api.js';
import type {
  Department,
  Employee,
  SalaryStatus,
  CycleMetrics,
} from '../types/index.js';
import { getCurrentPayPeriod } from '../utils/index.js';

export default function SalaryManagementPage(): React.JSX.Element {
  // Navigation & View State
  const [activeView, setActiveView] = useState<'directory' | 'exits'>('directory');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');

  // Filtering & Pagination State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [countryCode, setCountryCode] = useState<string>('');
  const [level, setLevel] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Data & Table State
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);

  // Exits State
  const [exits, setExits] = useState<Employee[]>([]);
  const [loadingExits, setLoadingExits] = useState<boolean>(false);
  const [generatingSettlementId, setGeneratingSettlementId] = useState<number | null>(null);
  const [disbursingSettlementId, setDisbursingSettlementId] = useState<number | null>(null);

  // Payroll Lifecycle State
  const [payoutPeriod, setPayoutPeriod] = useState<{ month: number; year: number }>(() => getCurrentPayPeriod());
  const [payrollStatus, setPayrollStatus] = useState<SalaryStatus | string>('DRAFT');
  const [cycleMetrics, setCycleMetrics] = useState<CycleMetrics | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isDisbursing, setIsDisbursing] = useState<boolean>(false);

  // Dedicated Error Modal State
  const [errorModal, setErrorModal] = useState<{
    isOpen: boolean;
    title?: string;
    message: string;
    statusCode: number;
    code?: string;
    isCodeIssue?: boolean;
    timestamp?: string;
    onRetry?: () => void;
  } | null>(null);

  const [retryEmployeeCount, setRetryEmployeeCount] = useState<number>(0);
  const [retryExitCount, setRetryExitCount] = useState<number>(0);

  const showError = (err: unknown, fallbackMessage?: string, onRetry?: () => void) => {
    console.error('[Application Error]:', err);
    if (err instanceof ApiError) {
      setErrorModal({
        isOpen: true,
        title: err.isCodeIssue ? 'System / Code Error' : 'Action Failed',
        message: err.message,
        statusCode: err.statusCode,
        code: err.code,
        isCodeIssue: err.isCodeIssue,
        timestamp: err.timestamp,
        onRetry,
      });
    } else {
      const errObj = err as { message?: string } | null;
      const message = errObj?.message || fallbackMessage || 'An unexpected error occurred';
      setErrorModal({
        isOpen: true,
        title: 'Unexpected Error',
        message,
        statusCode: 500,
        code: 'UnexpectedException',
        isCodeIssue: true,
        timestamp: new Date().toLocaleTimeString(),
        onRetry,
      });
    }
  };

  // Sync Cycle Status whenever payoutPeriod or selected department changes
  const refreshMetrics = useCallback(async () => {
    try {
      const res = await getSalaryMetrics({
        month: payoutPeriod.month,
        year: payoutPeriod.year,
        departmentId: selectedDeptId || undefined,
      });
      if (res) {
        setCycleMetrics(res);
        if (res.status) {
          setPayrollStatus(res.status);
        }
      }
    } catch (err) {
      console.error('Failed to fetch salary metrics for period:', err);
    }
  }, [payoutPeriod, selectedDeptId]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    refreshMetrics();
  }, [refreshMetrics]);

  // Modals State
  const [payslipEmployee, setPayslipEmployee] = useState<Employee | null>(null);
  const [editEmployee, setEditEmployee] = useState<Employee | null>(null);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState<boolean>(false);
  const [isDisburseModalOpen, setIsDisburseModalOpen] = useState<boolean>(false);
  const [isSavingSalary, setIsSavingSalary] = useState<boolean>(false);

  // Toast / Notification State (6s duration)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 6000);
  };

  // 1. Debounce Search Input (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // 2. Load Departments on Mount
  useEffect(() => {
    getDepartments()
      .then((data) => {
        setDepartments(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        showError(err, 'Failed to load departments');
      });
  }, []);

  // 3. Load Employees whenever filters or pagination change
  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getEmployees({
        departmentId: selectedDeptId,
        countryCode,
        level,
        search: debouncedSearch,
        page: currentPage,
        limit: pageSize,
        month: payoutPeriod.month,
        year: payoutPeriod.year,
      });

      const empList = data.data || [];
      const total = data.pagination?.total ?? empList.length;
      const pages = data.pagination?.totalPages ?? (Math.ceil(total / pageSize) || 1);

      setEmployees(empList);
      setTotalItems(total);
      setTotalPages(pages);
    } catch (err) {
      showError(err, 'Failed to load employees', () => setRetryEmployeeCount((c) => c + 1));
    } finally {
      setLoading(false);
    }
  }, [selectedDeptId, countryCode, level, debouncedSearch, currentPage, pageSize, payoutPeriod]);

  useEffect(() => {
    if (activeView === 'directory') {
      // oxlint-disable-next-line react/set-state-in-effect
      loadEmployees();
    }
  }, [loadEmployees, activeView, retryEmployeeCount]);

  // 4. Load Exiting Employees when Exits tab is active
  const loadExits = useCallback(async () => {
    setLoadingExits(true);
    try {
      const data = await getExitingEmployees({
        month: payoutPeriod.month,
        year: payoutPeriod.year,
      });
      setExits(Array.isArray(data) ? data : []);
    } catch (err) {
      showError(err, 'Failed to load exit settlements', () => setRetryExitCount((c) => c + 1));
    } finally {
      setLoadingExits(false);
    }
  }, [payoutPeriod]);

  useEffect(() => {
    if (activeView === 'exits') {
      // oxlint-disable-next-line react/set-state-in-effect
      loadExits();
    }
  }, [loadExits, activeView, retryExitCount]);

  const isFiltered = Boolean(selectedDeptId || countryCode || level || debouncedSearch);

  // 5. Actions: Open Payroll Generation Confirmation Dialog
  const handleOpenGenerateModal = () => {
    refreshMetrics();
    setIsGenerateModalOpen(true);
  };

  const handleConfirmGeneratePayroll = async () => {
    setIsGenerating(true);
    try {
      await generateMonthlyPayroll({
        month: payoutPeriod.month,
        year: payoutPeriod.year,
        departmentId: selectedDeptId || undefined,
        countryCode: countryCode || undefined,
        level: level || undefined,
        search: debouncedSearch || undefined,
      });
      setIsGenerateModalOpen(false);
      loadEmployees();
      refreshMetrics();
      if (activeView === 'exits') loadExits();
    } catch (err) {
      showError(err, 'Failed to generate monthly payroll');
    } finally {
      setIsGenerating(false);
    }
  };

  // 6. Actions: Disburse and Lock Payday (Confirmation Modal + Execution)
  const handleOpenDisburseModal = () => {
    if (selectedDeptId) {
      showToast('Payday disbursement must be executed from All Departments', 'error');
      return;
    }

    if (cycleMetrics && cycleMetrics.total_records < cycleMetrics.total_eligible) {
      showToast(
        `Cannot disburse payday: only ${cycleMetrics.total_records.toLocaleString()} of ${cycleMetrics.total_eligible.toLocaleString()} employees are generated. Please generate all departments first.`,
        'error'
      );
      return;
    }

    setIsDisburseModalOpen(true);
  };

  const handleConfirmDisburse = async () => {
    setIsDisbursing(true);
    try {
      const res = await disbursePayroll({
        month: payoutPeriod.month,
        year: payoutPeriod.year,
      });
      setPayrollStatus('PAID');
      setIsDisburseModalOpen(false);
      showToast(`🔒 Disbursed & locked ${(res.disbursedCount || cycleMetrics?.total_eligible || totalItems).toLocaleString()} employee records!`);
      loadEmployees();
      refreshMetrics();
      if (activeView === 'exits') loadExits();
    } catch (err) {
      showError(err, 'Failed to disburse payroll');
    } finally {
      setIsDisbursing(false);
    }
  };

  // 7. Actions: Save Salary Override
  const handleSaveSalaryAdjustment = async (
    employeeId: number,
    payload: { customAdditions: Array<{ name: string; amount: number }> }
  ) => {
    setIsSavingSalary(true);
    try {
      await updateEmployeeSalary(employeeId, {
        month: payoutPeriod.month,
        year: payoutPeriod.year,
        ...payload,
      });
      showToast('Salary adjustments saved successfully!');
      setEditEmployee(null);
      loadEmployees();
      refreshMetrics();
    } catch (err) {
      showError(err, 'Failed to save salary adjustments');
    } finally {
      setIsSavingSalary(false);
    }
  };

  // 8. Actions: Generate Settlement Proration for Exiting Employee
  const handleGenerateSettlement = async (empId: number) => {
    setGeneratingSettlementId(empId);
    try {
      const res = await generateSettlement(empId, {
        month: payoutPeriod.month,
        year: payoutPeriod.year,
      });
      showToast(`Settlement generated: ${res.netSalary ? `$${res.netSalary.toLocaleString()}` : 'Completed'}`);
      loadExits();
    } catch (err) {
      showError(err, 'Failed to generate exit settlement');
    } finally {
      setGeneratingSettlementId(null);
    }
  };

  // 9. Actions: Disburse and Lock Exit Settlement for an Exiting Employee
  const handleDisburseSettlement = async (empId: number) => {
    setDisbursingSettlementId(empId);
    try {
      await disburseSettlement(empId, {
        month: payoutPeriod.month,
        year: payoutPeriod.year,
      });
      showToast('Settlement disbursed and permanently locked.');
      loadExits();
      refreshMetrics();
    } catch (err) {
      showError(err, 'Failed to disburse exit settlement');
    } finally {
      setDisbursingSettlementId(null);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setCountryCode('');
    setLevel('');
    setSelectedDeptId('');
    setCurrentPage(1);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-4 duration-300">
          <div
            className={`px-5 py-3.5 rounded-2xl shadow-2xl font-bold text-sm tracking-wide flex items-center space-x-3 border border-white/10 ${
              toast.type === 'error'
                ? 'bg-rose-600 text-white'
                : 'bg-slate-900 text-white'
            }`}
          >
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* Header */}
      <Header
        activeView={activeView}
        setActiveView={setActiveView}
        payoutPeriod={payoutPeriod}
        onPeriodChange={setPayoutPeriod}
        payrollStatus={payrollStatus}
        cycleMetrics={cycleMetrics}
        exitsCount={exits.length}
      />

      {/* Main Content Area */}
      <main className="flex-1 pb-12">
        {activeView === 'directory' ? (
          <>
            {/* Horizontal Department Pill Bar */}
            <DepartmentPills
              departments={departments}
              selectedDeptId={selectedDeptId}
              onSelectDepartment={(id) => {
                setSelectedDeptId(id);
                setCurrentPage(1);
              }}
            />

            {/* Filter Toolbar (with Action Buttons between Search and Country Filter) */}
            <FilterToolbar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              countryCode={countryCode}
              onCountryChange={(cc) => {
                setCountryCode(cc);
                setCurrentPage(1);
              }}
              level={level}
              onLevelChange={(lvl) => {
                setLevel(lvl);
                setCurrentPage(1);
              }}
              onResetFilters={handleResetFilters}
              totalResults={totalItems}
              onGeneratePayroll={handleOpenGenerateModal}
              onDisbursePayroll={handleOpenDisburseModal}
              isGenerating={isGenerating}
              isDisbursing={isDisbursing}
              payrollStatus={payrollStatus}
              selectedDeptId={selectedDeptId}
              cycleMetrics={cycleMetrics}
              filteredCount={totalItems}
              isFiltered={isFiltered}
            />

            {/* Employee Table & Pagination */}
            <div className="w-full px-4 sm:px-6 lg:px-8 mt-5">
              <EmployeeTable
                employees={employees}
                loading={loading}
                onViewPayslip={setPayslipEmployee}
                onEditSalary={setEditEmployee}
              />

              <div className="mt-4">
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  totalItems={totalItems}
                  pageSize={pageSize}
                  onPageChange={setCurrentPage}
                  onPageSizeChange={(newSize) => {
                    setPageSize(newSize);
                    setCurrentPage(1);
                  }}
                />
              </div>
            </div>
          </>
        ) : (
          <div className="w-full px-4 sm:px-6 lg:px-8 mt-6">
            <SettlementView
              exits={exits}
              payoutPeriod={payoutPeriod}
              loading={loadingExits}
              onGenerateSettlement={handleGenerateSettlement}
              onDisburseSettlement={handleDisburseSettlement}
              onViewPayslip={setPayslipEmployee}
              generatingId={generatingSettlementId}
              disbursingId={disbursingSettlementId}
            />
          </div>
        )}
      </main>

      {/* Payslip Preview Modal */}
      {payslipEmployee && (
        <PayslipModal
          employee={payslipEmployee}
          payoutPeriod={payoutPeriod}
          onClose={() => setPayslipEmployee(null)}
        />
      )}

      {/* Salary Adjustment Editor Modal */}
      {editEmployee && (
        <SalaryEditModal
          key={editEmployee.id}
          employee={editEmployee}
          onClose={() => setEditEmployee(null)}
          onSave={handleSaveSalaryAdjustment}
          isSaving={isSavingSalary}
        />
      )}

      {/* Payroll Generation Confirmation Modal */}
      <GenerateConfirmModal
        isOpen={isGenerateModalOpen}
        onClose={() => setIsGenerateModalOpen(false)}
        onConfirm={handleConfirmGeneratePayroll}
        isGenerating={isGenerating}
        payoutPeriod={payoutPeriod}
        targetLabel={(() => {
          const eligibleCount = cycleMetrics?.total_eligible ?? totalItems;
          if (selectedDeptId) {
            const selectedDept = departments.find(
              (d) => d.department_id === selectedDeptId || String(d.id) === selectedDeptId
            );
            const deptName = selectedDept ? selectedDept.name : 'Department';
            return `${deptName} (${totalItems.toLocaleString()} employees)`;
          }
          if (countryCode || level || debouncedSearch) {
            return `Filtered Scope (${totalItems.toLocaleString()} employees)`;
          }
          return `All Departments (${eligibleCount.toLocaleString()} employees)`;
        })()}
        bonusRecipients={cycleMetrics?.bonus_recipients || []}
      />

      {/* Payday Disbursement Confirmation Modal */}
      <DisburseConfirmModal
        isOpen={isDisburseModalOpen}
        onClose={() => setIsDisburseModalOpen(false)}
        onConfirm={handleConfirmDisburse}
        isDisbursing={isDisbursing}
        payoutPeriod={payoutPeriod}
      />

      {/* Global Error Modal for API / System / Code Issues */}
      {errorModal && (
        <ErrorModal
          isOpen={errorModal.isOpen}
          onClose={() => setErrorModal(null)}
          title={errorModal.title}
          message={errorModal.message}
          statusCode={errorModal.statusCode}
          code={errorModal.code}
          isCodeIssue={errorModal.isCodeIssue}
          timestamp={errorModal.timestamp}
          onRetry={errorModal.onRetry}
        />
      )}
    </div>
  );
}
