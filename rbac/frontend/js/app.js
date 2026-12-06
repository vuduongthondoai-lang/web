
const { useState, useEffect } = React;

const API_URL = 'http://localhost:3001/api/v1';

// Axios instance
const api = axios.create({
    baseURL: API_URL
});

// Tự động thêm Access Token vào request
api.interceptors.request.use((config) => {
    const token = sessionStorage.getItem('accessToken');

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
});

// Xử lý khi token không còn hợp lệ
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            sessionStorage.removeItem('accessToken');
            sessionStorage.removeItem('currentUser');
            window.dispatchEvent(new Event('auth-expired'));
        }

        return Promise.reject(error);
    }
);

// =============================
// LOGIN COMPONENT
// =============================


function Login({ onLogin }) {
    const [email, setEmail] = useState('admin@example.com');
    const [password, setPassword] = useState('12345678');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e) => {
        e.preventDefault();

        setError('');
        setLoading(true);

        try {
            const response = await api.post('/auth/login', {
                email,
                password
            });

            const data = response.data;

            sessionStorage.setItem('accessToken', data.accessToken);
            sessionStorage.setItem(
                'currentUser',
                JSON.stringify(data.user)
            );

            onLogin(data.user);

        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Không thể kết nối đến máy chủ!'
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-container">
            <div className="login-box">

                <h2>RBAC System</h2>
                <p>Đăng nhập hệ thống quản lý</p>

                {/* TÀI KHOẢN DEMO */}
                <div style={{
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    padding: '15px',
                    borderRadius: '8px',
                    marginBottom: '20px',
                    color: '#1e40af',
                    textAlign: 'left'
                }}>
                    <h4 style={{ marginBottom: '10px' }}>
                        Thông tin tài khoản demo
                    </h4>

                    <p>
                        <strong>Email:</strong> admin@example.com
                    </p>

                    <p>
                        <strong>Mật khẩu:</strong> 12345678
                    </p>
                </div>

                <form onSubmit={handleLogin}>

                    <div className="form-group">
                        <label>Email</label>

                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Nhập email"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Mật khẩu</label>

                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Nhập mật khẩu"
                            required
                        />
                    </div>

                    <button
                        type="submit"
                        className="btn-primary btn-login"
                        disabled={loading}
                    >
                        {loading
                            ? 'Đang đăng nhập...'
                            : 'Đăng nhập'}
                    </button>

                    {error && (
                        <div className="message">
                            {error}
                        </div>
                    )}

                </form>
            </div>
        </div>
    );
}


// =============================
// DASHBOARD COMPONENT
// =============================


function Dashboard({ user, onLogout }) {
    const [activePage, setActivePage] = useState('dashboard');

    // =========================
    // STATES
    // =========================

    const [stats, setStats] = useState({
        users: 0,
        roles: 0,
        permissions: 0
    });

    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]);
    const [permissions, setPermissions] = useState([]);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const [search, setSearch] = useState('');

    // User form
    const [userForm, setUserForm] = useState({
        fullName: '',
        email: '',
        password: '',
        phone: ''
    });

    const [editingUser, setEditingUser] = useState(null);

    // Role form
    const [roleForm, setRoleForm] = useState({
        code: '',
        name: '',
        description: ''
    });

    const [editingRole, setEditingRole] = useState(null);

    // Permission form
    const [permissionForm, setPermissionForm] = useState({
        code: '',
        resource: '',
        action: '',
        description: ''
    });

    // User-role
    const [selectedUserId, setSelectedUserId] = useState('');
    const [assignedRoles, setAssignedRoles] = useState([]);
    const [assignedRoleId, setAssignedRoleId] = useState('');

    // Role-permission
    const [selectedRoleId, setSelectedRoleId] = useState('');
    const [assignedPermissions, setAssignedPermissions] = useState([]);
    const [assignedPermissionId, setAssignedPermissionId] = useState('');

    // =========================
    // HELPERS
    // =========================

    const extractArray = (data, preferredKeys = []) => {
        if (Array.isArray(data)) return data;

        if (!data || typeof data !== 'object') return null;

        const keys = [
            ...preferredKeys,
            'data',
            'result',
            'items',
            'users',
            'roles',
            'permissions'
        ];

        for (const key of keys) {
            if (data[key] !== undefined) {
                const result = extractArray(data[key], preferredKeys);
                if (result !== null) return result;
            }
        }

        return null;
    };

    const getId = (item) =>
        item.UserId ?? item.userId ??
        item.RoleId ?? item.roleId ??
        item.PermissionId ?? item.permissionId;

    const getRoleId = (item) => item.RoleId ?? item.roleId;

    const getPermissionId = (item) =>
        item.PermissionId ?? item.permissionId;

    const getUserId = (item) => item.UserId ?? item.userId;

    const showError = (err) => {
        return err.response?.data?.message ||
            err.message ||
            'Đã xảy ra lỗi.';
    };

    const clearMessages = () => {
        setError('');
        setMessage('');
    };

    // =========================
    // LOAD DATA
    // =========================

    const loadUsers = async () => {
        const response = await api.get('/users');
        const data = extractArray(response.data, ['users']);

        if (!data) throw new Error('Dữ liệu Users không hợp lệ.');

        setUsers(data);
        return data;
    };

    const loadRoles = async () => {
        const response = await api.get('/roles');
        const data = extractArray(response.data, ['roles']);

        if (!data) throw new Error('Dữ liệu Roles không hợp lệ.');

        setRoles(data);
        return data;
    };

    const loadPermissions = async () => {
        const response = await api.get('/permissions');
        const data = extractArray(response.data, ['permissions']);

        if (!data) throw new Error('Dữ liệu Permissions không hợp lệ.');

        setPermissions(data);
        return data;
    };

    const loadAllData = async () => {
        try {
            setLoading(true);
            clearMessages();

            const [userData, roleData, permissionData] =
                await Promise.all([
                    loadUsers(),
                    loadRoles(),
                    loadPermissions()
                ]);

            setStats({
                users: userData.length,
                roles: roleData.length,
                permissions: permissionData.length
            });

        } catch (err) {
            setError(showError(err));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAllData();
    }, []);

    useEffect(() => {
        if (activePage === 'users') loadUsersPage();
        if (activePage === 'roles') loadRolesPage();
        if (activePage === 'permissions') loadPermissionsPage();
    }, [activePage]);

    // Các hàm tải dữ liệu từng trang
    const loadUsersPage = async () => {
        try {
            setLoading(true);
            clearMessages();
            await loadUsers();
        } catch (err) {
            setError(showError(err));
        } finally {
            setLoading(false);
        }
    };

    const loadRolesPage = async () => {
        try {
            setLoading(true);
            clearMessages();
            await loadRoles();
        } catch (err) {
            setError(showError(err));
        } finally {
            setLoading(false);
        }
    };

    const loadPermissionsPage = async () => {
        try {
            setLoading(true);
            clearMessages();
            await loadPermissions();
        } catch (err) {
            setError(showError(err));
        } finally {
            setLoading(false);
        }
    };

    const refreshEverything = async () => {
        await loadAllData();
    };

    // =========================
    // USERS CRUD
    // =========================

    const resetUserForm = () => {
        setUserForm({
            fullName: '',
            email: '',
            password: '',
            phone: ''
        });
        setEditingUser(null);
    };

    const handleUserSubmit = async (e) => {
        e.preventDefault();
        clearMessages();

        try {
            if (editingUser) {
                await api.put(`/users/${editingUser}`, {
                    fullName: userForm.fullName,
                    phone: userForm.phone,
                    status: userForm.status
                });

                setMessage('Cập nhật người dùng thành công!');
            } else {
                await api.post('/auth/register', userForm);

                setMessage(
                    'Tạo người dùng thành công! Vai trò mặc định là member.'
                );
            }

            resetUserForm();
            await loadUsers();
            await loadAllData();

        } catch (err) {
            setError(showError(err));
        }
    };

    const startEditUser = (item) => {
        setEditingUser(getUserId(item));

        setUserForm({
            fullName: item.FullName ?? item.fullName ?? '',
            email: item.Email ?? item.email ?? '',
            password: '',
            phone: item.Phone ?? item.phone ?? '',
            status: item.Status ?? item.status ?? 'active'
        });

        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleDeleteUser = async (id) => {
        if (!window.confirm('Bạn có chắc chắn muốn xóa người dùng này?')) {
            return;
        }

        try {
            clearMessages();
            await api.delete(`/users/${id}`);

            setMessage('Xóa người dùng thành công!');
            await loadUsers();
            await loadAllData();

        } catch (err) {
            setError(showError(err));
        }
    };

    const handleToggleUserStatus = async (item) => {
        const id = getUserId(item);
        const status = item.Status ?? item.status;
        const newStatus = status === 'active' ? 'locked' : 'active';

        if (!window.confirm(
            `Bạn muốn chuyển trạng thái tài khoản thành ${newStatus}?`
        )) return;

        try {
            clearMessages();

            await api.put(`/users/${id}`, {
                fullName: item.FullName ?? item.fullName,
                phone: item.Phone ?? item.phone,
                status: newStatus
            });

            setMessage('Cập nhật trạng thái thành công!');
            await loadUsers();

        } catch (err) {
            setError(showError(err));
        }
    };

    // =========================
    // ROLES CRUD
    // =========================

    const resetRoleForm = () => {
        setRoleForm({
            code: '',
            name: '',
            description: ''
        });
        setEditingRole(null);
    };

    const handleRoleSubmit = async (e) => {
        e.preventDefault();
        clearMessages();

        try {
            if (editingRole) {
                await api.put(`/roles/${editingRole}`, {
                    name: roleForm.name,
                    description: roleForm.description
                });

                setMessage('Cập nhật vai trò thành công!');
            } else {
                await api.post('/roles', roleForm);
                setMessage('Tạo vai trò thành công!');
            }

            resetRoleForm();
            await loadRoles();
            await loadAllData();

        } catch (err) {
            setError(showError(err));
        }
    };

    const startEditRole = (item) => {
        setEditingRole(getRoleId(item));

        setRoleForm({
            code: item.Code ?? item.code ?? '',
            name: item.Name ?? item.name ?? '',
            description: item.Description ?? item.description ?? ''
        });
    };

    const handleDeleteRole = async (id) => {
        if (!window.confirm('Bạn có chắc chắn muốn xóa vai trò này?')) {
            return;
        }

        try {
            clearMessages();
            await api.delete(`/roles/${id}`);

            setMessage('Xóa vai trò thành công!');
            await loadRoles();
            await loadAllData();

        } catch (err) {
            setError(showError(err));
        }
    };

    // =========================
    // PERMISSIONS CRUD
    // =========================

    const resetPermissionForm = () => {
        setPermissionForm({
            code: '',
            resource: '',
            action: '',
            description: ''
        });
    };

    const handlePermissionSubmit = async (e) => {
        e.preventDefault();
        clearMessages();

        try {
            await api.post('/permissions', permissionForm);

            setMessage('Tạo quyền thành công!');
            resetPermissionForm();

            await loadPermissions();
            await loadAllData();

        } catch (err) {
            setError(showError(err));
        }
    };

    const handleDeletePermission = async (id) => {
        if (!window.confirm('Bạn có chắc chắn muốn xóa quyền này?')) {
            return;
        }

        try {
            clearMessages();
            await api.delete(`/permissions/${id}`);

            setMessage('Xóa quyền thành công!');
            await loadPermissions();
            await loadAllData();

        } catch (err) {
            setError(showError(err));
        }
    };

    // =========================
    // USER ROLES
    // =========================

    const loadUserRoles = async (userId) => {
        try {
            clearMessages();

            const response = await api.get(`/user-roles/${userId}`);
            const data = extractArray(response.data, ['roles']);

            if (!data) {
                throw new Error('Không đọc được vai trò của người dùng.');
            }

            setAssignedRoles(data);

        } catch (err) {
            setAssignedRoles([]);
            setError(showError(err));
        }
    };

    const handleAssignRole = async (e) => {
        e.preventDefault();

        if (!selectedUserId || !assignedRoleId) {
            setError('Vui lòng chọn người dùng và vai trò.');
            return;
        }

        try {
            clearMessages();

            await api.post(`/user-roles/${selectedUserId}`, {
                roleId: Number(assignedRoleId)
            });

            setMessage('Gán vai trò thành công!');
            setAssignedRoleId('');

            await loadUserRoles(selectedUserId);

        } catch (err) {
            setError(showError(err));
        }
    };

    const handleRevokeRole = async (roleId) => {
        if (!window.confirm('Bạn muốn thu hồi vai trò này?')) return;

        try {
            clearMessages();

            await api.delete(
                `/user-roles/${selectedUserId}/${roleId}`
            );

            setMessage('Thu hồi vai trò thành công!');
            await loadUserRoles(selectedUserId);

        } catch (err) {
            setError(showError(err));
        }
    };

    // =========================
    // ROLE PERMISSIONS
    // =========================

    const loadRolePermissions = async (roleId) => {
        try {
            clearMessages();

            const response = await api.get(
                `/role-permissions/${roleId}`
            );

            const data = extractArray(
                response.data,
                ['permissions']
            );

            if (!data) {
                throw new Error('Không đọc được quyền của vai trò.');
            }

            setAssignedPermissions(data);

        } catch (err) {
            setAssignedPermissions([]);
            setError(showError(err));
        }
    };

    const handleAssignPermission = async (e) => {
        e.preventDefault();

        if (!selectedRoleId || !assignedPermissionId) {
            setError('Vui lòng chọn vai trò và quyền.');
            return;
        }

        try {
            clearMessages();

            await api.post(`/role-permissions/${selectedRoleId}`, {
                permissionId: Number(assignedPermissionId)
            });

            setMessage('Gán quyền thành công!');
            setAssignedPermissionId('');

            await loadRolePermissions(selectedRoleId);

        } catch (err) {
            setError(showError(err));
        }
    };

    const handleRevokePermission = async (permissionId) => {
        if (!window.confirm('Bạn muốn thu hồi quyền này?')) return;

        try {
            clearMessages();

            await api.delete(
                `/role-permissions/${selectedRoleId}/${permissionId}`
            );

            setMessage('Thu hồi quyền thành công!');
            await loadRolePermissions(selectedRoleId);

        } catch (err) {
            setError(showError(err));
        }
    };

    // =========================
    // SEARCH
    // =========================

    const filteredUsers = users.filter((item) => {
        const name = item.FullName ?? item.fullName ?? '';
        const email = item.Email ?? item.email ?? '';
        const keyword = search.toLowerCase();

        return (
            name.toLowerCase().includes(keyword) ||
            email.toLowerCase().includes(keyword)
        );
    });

    const filteredRoles = roles.filter((item) => {
        const name = item.Name ?? item.name ?? '';
        const code = item.Code ?? item.code ?? '';
        const keyword = search.toLowerCase();

        return (
            name.toLowerCase().includes(keyword) ||
            code.toLowerCase().includes(keyword)
        );
    });

    const filteredPermissions = permissions.filter((item) => {
        const code = item.Code ?? item.code ?? '';
        const resource = item.Resource ?? item.resource ?? '';
        const keyword = search.toLowerCase();

        return (
            code.toLowerCase().includes(keyword) ||
            resource.toLowerCase().includes(keyword)
        );
    });

    // =========================
    // UI HELPERS
    // =========================

    const inputStyle = {
        width: '100%',
        padding: '10px',
        marginBottom: '12px',
        border: '1px solid #ddd',
        borderRadius: '6px',
        boxSizing: 'border-box'
    };

    const actionStyle = {
        padding: '7px 11px',
        margin: '3px',
        border: 'none',
        borderRadius: '5px',
        cursor: 'pointer'
    };

    const primaryButton = {
        ...actionStyle,
        background: '#2563eb',
        color: 'white'
    };

    const dangerButton = {
        ...actionStyle,
        background: '#dc2626',
        color: 'white'
    };

    const secondaryButton = {
        ...actionStyle,
        background: '#64748b',
        color: 'white'
    };

    const formStyle = {
        background: 'white',
        padding: '20px',
        borderRadius: '8px',
        marginBottom: '20px',
        boxShadow: '0 1px 4px rgba(0,0,0,0.08)'
    };

    const tableStyle = {
        width: '100%',
        borderCollapse: 'collapse'
    };

    const cellStyle = {
        padding: '12px',
        borderBottom: '1px solid #eee',
        textAlign: 'left'
    };

    // =========================
    // MAIN UI
    // =========================

    return (
        <div className="dashboard">

            <aside className="sidebar">
                <h2>RBAC SYSTEM</h2>

                {[
                    ['dashboard', 'Dashboard'],
                    ['users', 'Users'],
                    ['roles', 'Roles'],
                    ['permissions', 'Permissions'],
                    ['user-roles', 'User Roles'],
                    ['role-permissions', 'Role Permissions']
                ].map(([page, label]) => (
                    <button
                        key={page}
                        className={activePage === page ? 'active' : ''}
                        onClick={() => {
                            setActivePage(page);
                            setSearch('');
                            clearMessages();
                        }}
                    >
                        {label}
                    </button>
                ))}
            </aside>

            <main className="main-content">

                <div className="topbar">
                    <div>
                        <h2>
                            {activePage === 'dashboard'
                                ? 'Dashboard'
                                : activePage.replace('-', ' ').toUpperCase()}
                        </h2>

                        <p>
                            Xin chào, {user?.fullName || user?.email}
                        </p>
                    </div>

                    <button
                        className="btn-logout"
                        onClick={onLogout}
                    >
                        Đăng xuất
                    </button>
                </div>

                {error && (
                    <div className="message" style={{ marginBottom: 15 }}>
                        {error}
                    </div>
                )}

                {message && (
                    <div style={{
                        background: '#dcfce7',
                        color: '#166534',
                        padding: '12px',
                        borderRadius: '6px',
                        marginBottom: '15px'
                    }}>
                        {message}
                    </div>
                )}

                {loading && (
                    <p>Đang tải dữ liệu...</p>
                )}

                {/* ================= DASHBOARD ================= */}

                {activePage === 'dashboard' && (
                    <>
                        <h3>Tổng quan hệ thống</h3>

                        <div className="stats-container">
                            <div className="stat-card">
                                <h3>Người dùng</h3>
                                <p>{stats.users}</p>
                            </div>

                            <div className="stat-card">
                                <h3>Vai trò</h3>
                                <p>{stats.roles}</p>
                            </div>

                            <div className="stat-card">
                                <h3>Quyền</h3>
                                <p>{stats.permissions}</p>
                            </div>
                        </div>

                        <button
                            style={primaryButton}
                            onClick={refreshEverything}
                        >
                            Làm mới thống kê
                        </button>
                    </>
                )}

                {/* ================= USERS ================= */}

                {activePage === 'users' && (
                    <>
                        <h3>Quản lý người dùng</h3>

                        <div style={formStyle}>
                            <h3>
                                {editingUser
                                    ? 'Cập nhật người dùng'
                                    : 'Thêm người dùng mới'}
                            </h3>

                            <form onSubmit={handleUserSubmit}>
                                <input
                                    style={inputStyle}
                                    placeholder="Họ và tên"
                                    value={userForm.fullName}
                                    onChange={(e) => setUserForm({
                                        ...userForm,
                                        fullName: e.target.value
                                    })}
                                    required
                                />

                                {!editingUser && (
                                    <>
                                        <input
                                            style={inputStyle}
                                            type="email"
                                            placeholder="Email"
                                            value={userForm.email}
                                            onChange={(e) => setUserForm({
                                                ...userForm,
                                                email: e.target.value
                                            })}
                                            required
                                        />

                                        <input
                                            style={inputStyle}
                                            type="password"
                                            placeholder="Mật khẩu (ít nhất 8 ký tự)"
                                            value={userForm.password}
                                            onChange={(e) => setUserForm({
                                                ...userForm,
                                                password: e.target.value
                                            })}
                                            minLength="8"
                                            required
                                        />
                                    </>
                                )}

                                <input
                                    style={inputStyle}
                                    placeholder="Số điện thoại"
                                    value={userForm.phone}
                                    onChange={(e) => setUserForm({
                                        ...userForm,
                                        phone: e.target.value
                                    })}
                                />

                                {editingUser && (
                                    <select
                                        style={inputStyle}
                                        value={userForm.status}
                                        onChange={(e) => setUserForm({
                                            ...userForm,
                                            status: e.target.value
                                        })}
                                    >
                                        <option value="active">Active</option>
                                        <option value="locked">Locked</option>
                                    </select>
                                )}

                                <button
                                    type="submit"
                                    style={primaryButton}
                                >
                                    {editingUser ? 'Lưu thay đổi' : 'Tạo người dùng'}
                                </button>

                                {editingUser && (
                                    <button
                                        type="button"
                                        style={secondaryButton}
                                        onClick={resetUserForm}
                                    >
                                        Hủy
                                    </button>
                                )}
                            </form>
                        </div>

                        <div className="table-container">
                            <h3>Danh sách người dùng</h3>

                            <input
                                style={inputStyle}
                                placeholder="Tìm kiếm theo tên hoặc email..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />

                            <div style={{ overflowX: 'auto' }}>
                                <table style={tableStyle}>
                                    <thead>
                                        <tr>
                                            {['ID', 'Họ tên', 'Email', 'Điện thoại', 'Trạng thái', 'Thao tác'].map(x => (
                                                <th key={x} style={cellStyle}>{x}</th>
                                            ))}
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {filteredUsers.map((item) => {
                                            const id = getUserId(item);
                                            const status = item.Status ?? item.status;

                                            return (
                                                <tr key={id}>
                                                    <td style={cellStyle}>{id}</td>
                                                    <td style={cellStyle}>{item.FullName ?? item.fullName}</td>
                                                    <td style={cellStyle}>{item.Email ?? item.email}</td>
                                                    <td style={cellStyle}>{item.Phone ?? item.phone ?? '—'}</td>
                                                    <td style={cellStyle}>{status}</td>
                                                    <td style={cellStyle}>
                                                        <button
                                                            style={primaryButton}
                                                            onClick={() => startEditUser(item)}
                                                        >
                                                            Sửa
                                                        </button>

                                                        <button
                                                            style={secondaryButton}
                                                            onClick={() => handleToggleUserStatus(item)}
                                                        >
                                                            {status === 'active' ? 'Khóa' : 'Mở khóa'}
                                                        </button>

                                                        <button
                                                            style={dangerButton}
                                                            onClick={() => handleDeleteUser(id)}
                                                        >
                                                            Xóa
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}

                                        {filteredUsers.length === 0 && (
                                            <tr>
                                                <td colSpan="6" style={cellStyle}>
                                                    Không tìm thấy người dùng.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </>
                )}

                {/* ================= ROLES ================= */}

                {activePage === 'roles' && (
                    <>
                        <h3>Quản lý vai trò</h3>

                        <div style={formStyle}>
                            <h3>
                                {editingRole ? 'Cập nhật vai trò' : 'Tạo vai trò mới'}
                            </h3>

                            <form onSubmit={handleRoleSubmit}>
                                {!editingRole && (
                                    <input
                                        style={inputStyle}
                                        placeholder="Mã vai trò, ví dụ: content_manager"
                                        value={roleForm.code}
                                        onChange={(e) => setRoleForm({
                                            ...roleForm,
                                            code: e.target.value
                                        })}
                                        required
                                    />
                                )}

                                <input
                                    style={inputStyle}
                                    placeholder="Tên vai trò"
                                    value={roleForm.name}
                                    onChange={(e) => setRoleForm({
                                        ...roleForm,
                                        name: e.target.value
                                    })}
                                    required
                                />

                                <textarea
                                    style={inputStyle}
                                    placeholder="Mô tả vai trò"
                                    value={roleForm.description}
                                    onChange={(e) => setRoleForm({
                                        ...roleForm,
                                        description: e.target.value
                                    })}
                                />

                                <button type="submit" style={primaryButton}>
                                    {editingRole ? 'Lưu thay đổi' : 'Tạo vai trò'}
                                </button>

                                {editingRole && (
                                    <button
                                        type="button"
                                        style={secondaryButton}
                                        onClick={resetRoleForm}
                                    >
                                        Hủy
                                    </button>
                                )}
                            </form>
                        </div>

                        <div className="table-container">
                            <h3>Danh sách Roles</h3>

                            <input
                                style={inputStyle}
                                placeholder="Tìm kiếm vai trò..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />

                            <div style={{ overflowX: 'auto' }}>
                                <table style={tableStyle}>
                                    <thead>
                                        <tr>
                                            <th style={cellStyle}>ID</th>
                                            <th style={cellStyle}>Code</th>
                                            <th style={cellStyle}>Tên</th>
                                            <th style={cellStyle}>Mô tả</th>
                                            <th style={cellStyle}>Thao tác</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {filteredRoles.map((item) => {
                                            const id = getRoleId(item);
                                            const isSystem = item.IsSystem ?? item.isSystem;

                                            return (
                                                <tr key={id}>
                                                    <td style={cellStyle}>{id}</td>
                                                    <td style={cellStyle}>{item.Code ?? item.code}</td>
                                                    <td style={cellStyle}>{item.Name ?? item.name}</td>
                                                    <td style={cellStyle}>{item.Description ?? item.description}</td>
                                                    <td style={cellStyle}>
                                                        <button
                                                            style={primaryButton}
                                                            disabled={Boolean(isSystem)}
                                                            onClick={() => startEditRole(item)}
                                                        >
                                                            Sửa
                                                        </button>

                                                        <button
                                                            style={dangerButton}
                                                            disabled={Boolean(isSystem)}
                                                            onClick={() => handleDeleteRole(id)}
                                                        >
                                                            Xóa
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </>
                )}

                {/* ================= PERMISSIONS ================= */}

                {activePage === 'permissions' && (
                    <>
                        <h3>Quản lý quyền</h3>

                        <div style={formStyle}>
                            <h3>Tạo quyền mới</h3>

                            <form onSubmit={handlePermissionSubmit}>
                                <input
                                    style={inputStyle}
                                    placeholder="Resource, ví dụ: reports"
                                    value={permissionForm.resource}
                                    onChange={(e) => {
                                        const resource = e.target.value;
                                        setPermissionForm({
                                            ...permissionForm,
                                            resource,
                                            code: `${resource}.${permissionForm.action}`
                                        });
                                    }}
                                    required
                                />

                                <input
                                    style={inputStyle}
                                    placeholder="Action, ví dụ: read"
                                    value={permissionForm.action}
                                    onChange={(e) => {
                                        const action = e.target.value;
                                        setPermissionForm({
                                            ...permissionForm,
                                            action,
                                            code: `${permissionForm.resource}.${action}`
                                        });
                                    }}
                                    required
                                />

                                <input
                                    style={inputStyle}
                                    placeholder="Permission Code"
                                    value={permissionForm.code}
                                    onChange={(e) => setPermissionForm({
                                        ...permissionForm,
                                        code: e.target.value
                                    })}
                                    required
                                />

                                <textarea
                                    style={inputStyle}
                                    placeholder="Mô tả quyền"
                                    value={permissionForm.description}
                                    onChange={(e) => setPermissionForm({
                                        ...permissionForm,
                                        description: e.target.value
                                    })}
                                />

                                <button type="submit" style={primaryButton}>
                                    Tạo quyền
                                </button>
                            </form>
                        </div>

                        <div className="table-container">
                            <h3>Danh sách Permissions</h3>

                            <input
                                style={inputStyle}
                                placeholder="Tìm kiếm quyền..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />

                            <div style={{ overflowX: 'auto' }}>
                                <table style={tableStyle}>
                                    <thead>
                                        <tr>
                                            <th style={cellStyle}>ID</th>
                                            <th style={cellStyle}>Code</th>
                                            <th style={cellStyle}>Resource</th>
                                            <th style={cellStyle}>Action</th>
                                            <th style={cellStyle}>Mô tả</th>
                                            <th style={cellStyle}>Thao tác</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {filteredPermissions.map((item) => {
                                            const id = getPermissionId(item);

                                            return (
                                                <tr key={id}>
                                                    <td style={cellStyle}>{id}</td>
                                                    <td style={cellStyle}>{item.Code ?? item.code}</td>
                                                    <td style={cellStyle}>{item.Resource ?? item.resource}</td>
                                                    <td style={cellStyle}>{item.Action ?? item.action}</td>
                                                    <td style={cellStyle}>{item.Description ?? item.description}</td>
                                                    <td style={cellStyle}>
                                                        <button
                                                            style={dangerButton}
                                                            onClick={() => handleDeletePermission(id)}
                                                        >
                                                            Xóa
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </>
                )}

                {/* ================= USER ROLES ================= */}

                {activePage === 'user-roles' && (
                    <>
                        <h3>Gán vai trò cho người dùng</h3>

                        <div style={formStyle}>
                            <label>Chọn người dùng</label>

                            <select
                                style={inputStyle}
                                value={selectedUserId}
                                onChange={(e) => {
                                    const id = e.target.value;
                                    setSelectedUserId(id);
                                    setAssignedRoles([]);
                                    if (id) loadUserRoles(id);
                                }}
                            >
                                <option value="">-- Chọn người dùng --</option>

                                {users.map((item) => (
                                    <option
                                        key={getUserId(item)}
                                        value={getUserId(item)}
                                    >
                                        {item.FullName ?? item.fullName} - {item.Email ?? item.email}
                                    </option>
                                ))}
                            </select>

                            <form onSubmit={handleAssignRole}>
                                <label>Chọn vai trò cần gán</label>

                                <select
                                    style={inputStyle}
                                    value={assignedRoleId}
                                    onChange={(e) => setAssignedRoleId(e.target.value)}
                                    required
                                >
                                    <option value="">-- Chọn vai trò --</option>

                                    {roles.map((item) => (
                                        <option
                                            key={getRoleId(item)}
                                            value={getRoleId(item)}
                                        >
                                            {item.Name ?? item.name} ({item.Code ?? item.code})
                                        </option>
                                    ))}
                                </select>

                                <button
                                    type="submit"
                                    style={primaryButton}
                                    disabled={!selectedUserId}
                                >
                                    Gán vai trò
                                </button>
                            </form>
                        </div>

                        {selectedUserId && (
                            <div className="table-container">
                                <h3>Vai trò hiện tại</h3>

                                <table style={tableStyle}>
                                    <thead>
                                        <tr>
                                            <th style={cellStyle}>ID</th>
                                            <th style={cellStyle}>Code</th>
                                            <th style={cellStyle}>Tên vai trò</th>
                                            <th style={cellStyle}>Thao tác</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {assignedRoles.map((item) => {
                                            const id = getRoleId(item);

                                            return (
                                                <tr key={id}>
                                                    <td style={cellStyle}>{id}</td>
                                                    <td style={cellStyle}>{item.Code ?? item.code}</td>
                                                    <td style={cellStyle}>{item.Name ?? item.name}</td>
                                                    <td style={cellStyle}>
                                                        <button
                                                            style={dangerButton}
                                                            onClick={() => handleRevokeRole(id)}
                                                        >
                                                            Thu hồi
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}

                                        {assignedRoles.length === 0 && (
                                            <tr>
                                                <td colSpan="4" style={cellStyle}>
                                                    Người dùng chưa có vai trò.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </>
                )}

                {/* ================= ROLE PERMISSIONS ================= */}

                {activePage === 'role-permissions' && (
                    <>
                        <h3>Gán quyền cho vai trò</h3>

                        <div style={formStyle}>
                            <label>Chọn vai trò</label>

                            <select
                                style={inputStyle}
                                value={selectedRoleId}
                                onChange={(e) => {
                                    const id = e.target.value;
                                    setSelectedRoleId(id);
                                    setAssignedPermissions([]);
                                    if (id) loadRolePermissions(id);
                                }}
                            >
                                <option value="">-- Chọn vai trò --</option>

                                {roles.map((item) => (
                                    <option
                                        key={getRoleId(item)}
                                        value={getRoleId(item)}
                                    >
                                        {item.Name ?? item.name} ({item.Code ?? item.code})
                                    </option>
                                ))}
                            </select>

                            <form onSubmit={handleAssignPermission}>
                                <label>Chọn quyền cần gán</label>

                                <select
                                    style={inputStyle}
                                    value={assignedPermissionId}
                                    onChange={(e) => setAssignedPermissionId(e.target.value)}
                                    required
                                >
                                    <option value="">-- Chọn quyền --</option>

                                    {permissions.map((item) => (
                                        <option
                                            key={getPermissionId(item)}
                                            value={getPermissionId(item)}
                                        >
                                            {item.Code ?? item.code}
                                        </option>
                                    ))}
                                </select>

                                <button
                                    type="submit"
                                    style={primaryButton}
                                    disabled={!selectedRoleId}
                                >
                                    Gán quyền
                                </button>
                            </form>
                        </div>

                        {selectedRoleId && (
                            <div className="table-container">
                                <h3>Quyền hiện tại</h3>

                                <table style={tableStyle}>
                                    <thead>
                                        <tr>
                                            <th style={cellStyle}>ID</th>
                                            <th style={cellStyle}>Code</th>
                                            <th style={cellStyle}>Resource</th>
                                            <th style={cellStyle}>Action</th>
                                            <th style={cellStyle}>Thao tác</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {assignedPermissions.map((item) => {
                                            const id = getPermissionId(item);

                                            return (
                                                <tr key={id}>
                                                    <td style={cellStyle}>{id}</td>
                                                    <td style={cellStyle}>{item.Code ?? item.code}</td>
                                                    <td style={cellStyle}>{item.Resource ?? item.resource}</td>
                                                    <td style={cellStyle}>{item.Action ?? item.action}</td>
                                                    <td style={cellStyle}>
                                                        <button
                                                            style={dangerButton}
                                                            onClick={() => handleRevokePermission(id)}
                                                        >
                                                            Thu hồi
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}

                                        {assignedPermissions.length === 0 && (
                                            <tr>
                                                <td colSpan="5" style={cellStyle}>
                                                    Vai trò chưa có quyền nào.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </>
                )}

            </main>
        </div>
    );
}

// =============================
// MAIN APPLICATION
// =============================

function App() {
    const [user, setUser] = useState(() => {
        const savedUser = sessionStorage.getItem('currentUser');

        return savedUser ? JSON.parse(savedUser) : null;
    });

    const [checkingAuth, setCheckingAuth] = useState(
        Boolean(sessionStorage.getItem('accessToken'))
    );

    useEffect(() => {
        const handleAuthExpired = () => {
            setUser(null);
            setCheckingAuth(false);
        };

        window.addEventListener('auth-expired', handleAuthExpired);

        return () => {
            window.removeEventListener('auth-expired', handleAuthExpired);
        };
    }, []);

    // Kiểm tra token với Backend khi tải lại trang
    useEffect(() => {
        const token = sessionStorage.getItem('accessToken');

        if (!token) {
            setCheckingAuth(false);
            return;
        }

        api.get('/roles')
            .then(() => {
                // Token hợp lệ, giữ trạng thái đăng nhập
                // /roles yêu cầu roles.read; không phải user nào cũng có quyền này.
                // Việc xác thực token sẽ được kiểm tra bằng endpoint riêng ở bước sau.
            })
            .catch((error) => {
                if (error.response?.status === 401) {
                    sessionStorage.removeItem('accessToken');
                    sessionStorage.removeItem('currentUser');
                    setUser(null);
                }
            })
            .finally(() => {
                setCheckingAuth(false);
            });
    }, []);

    const handleLogin = (userData) => {
        setUser(userData);
    };

    const handleLogout = () => {
        sessionStorage.removeItem('accessToken');
        sessionStorage.removeItem('currentUser');
        setUser(null);
    };

    if (checkingAuth) {
        return <div style={{ padding: 30 }}>Đang kiểm tra đăng nhập...</div>;
    }

    return user
        ? <Dashboard user={user} onLogout={handleLogout} />
        : <Login onLogin={handleLogin} />;
}

// Render React
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
