"""A per-PDF Job Object. Only the supervisor keeps a handle during parsing."""

import ctypes as c
import secrets
from contextlib import contextmanager
from ctypes.wintypes import BOOL, DWORD, HANDLE, LPCWSTR, LPVOID

# Windows SDK winnt.h. These use native alignment and pointer-sized SIZE_T.
_PROCESS_TIME = 0x0002
_ACTIVE_PROCESS = 0x0008
_PROCESS_MEMORY = 0x0100
_KILL_ON_CLOSE = 0x2000
_ASSIGN_PROCESS = 0x0001
_EXTENDED_LIMIT_INFORMATION = 9
_ERROR_ALREADY_EXISTS = 183


class _BasicLimits(c.Structure):
    _fields_ = [
        ("PerProcessUserTimeLimit", c.c_int64),
        ("PerJobUserTimeLimit", c.c_int64),
        ("LimitFlags", DWORD),
        ("MinimumWorkingSetSize", c.c_size_t),
        ("MaximumWorkingSetSize", c.c_size_t),
        ("ActiveProcessLimit", DWORD),
        ("Affinity", c.c_size_t),
        ("PriorityClass", DWORD),
        ("SchedulingClass", DWORD),
    ]


class _ExtendedLimits(c.Structure):
    _fields_ = [
        ("BasicLimitInformation", _BasicLimits),
        ("IoInfo", c.c_uint64 * 6),
        ("ProcessMemoryLimit", c.c_size_t),
        ("JobMemoryLimit", c.c_size_t),
        ("PeakProcessMemoryUsed", c.c_size_t),
        ("PeakJobMemoryUsed", c.c_size_t),
    ]


_kernel = c.WinDLL("kernel32", use_last_error=True)
_kernel.CreateJobObjectW.argtypes = [LPVOID, LPCWSTR]
_kernel.CreateJobObjectW.restype = HANDLE
_kernel.OpenJobObjectW.argtypes = [DWORD, BOOL, LPCWSTR]
_kernel.OpenJobObjectW.restype = HANDLE
_kernel.SetInformationJobObject.argtypes = [HANDLE, c.c_int, LPVOID, DWORD]
_kernel.SetInformationJobObject.restype = BOOL
_kernel.GetCurrentProcess.argtypes = []
_kernel.GetCurrentProcess.restype = HANDLE
_kernel.AssignProcessToJobObject.argtypes = [HANDLE, HANDLE]
_kernel.AssignProcessToJobObject.restype = BOOL
_kernel.CloseHandle.argtypes = [HANDLE]
_kernel.CloseHandle.restype = BOOL


@contextmanager
def parser_job(memory_bytes: int, cpu_seconds: int):
    name = "Local\\SpecGuardPDF-" + secrets.token_hex(16)
    c.set_last_error(0)
    handle = _kernel.CreateJobObjectW(None, name)
    if not handle:
        raise c.WinError(c.get_last_error())
    try:
        if c.get_last_error() == _ERROR_ALREADY_EXISTS:
            raise OSError("PDF job name collision")
        limits = _ExtendedLimits()
        basic = limits.BasicLimitInformation
        basic.LimitFlags = _PROCESS_TIME | _ACTIVE_PROCESS | _PROCESS_MEMORY | _KILL_ON_CLOSE
        basic.ActiveProcessLimit = 1
        basic.PerProcessUserTimeLimit = cpu_seconds * 10_000_000  # 100 ns units
        limits.ProcessMemoryLimit = memory_bytes
        if not _kernel.SetInformationJobObject(
            handle, _EXTENDED_LIMIT_INFORMATION, c.byref(limits), c.sizeof(limits)
        ):
            raise c.WinError(c.get_last_error())
        yield name
    finally:
        _kernel.CloseHandle(handle)


def enter_parser_job(name: str):
    # A venv launcher may run the interpreter in a different process. Join
    # from the interpreter itself before reading any document bytes.
    handle = _kernel.OpenJobObjectW(_ASSIGN_PROCESS, False, name)
    if not handle:
        raise c.WinError(c.get_last_error())
    try:
        if not _kernel.AssignProcessToJobObject(handle, _kernel.GetCurrentProcess()):
            raise c.WinError(c.get_last_error())
    finally:
        if not _kernel.CloseHandle(handle):
            raise c.WinError(c.get_last_error())
