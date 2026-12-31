import Link from "next/link";
import { redirect } from "next/navigation";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LedgerMark } from "@/components/Icons";
import { getAdminOverview } from "@/lib/admin";
import { deleteUser, logoutAction, setUserRole } from "@/lib/admin-actions";
import { getCurrentUser } from "@/lib/auth";
import { PHASE_LABEL } from "@/lib/providers";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin — Learn Anything" };

const dateFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function fmt(ms: number): string {
  return ms ? dateFmt.format(new Date(ms)) : "—";
}

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/");

  const { users, recent, stats } = await getAdminOverview();

  return (
    <div className="admin">
      <header className="toolbar admin-top">
        <div className="brand">
          <span className="brand-mark">
            <LedgerMark size={18} />
          </span>
          <span className="brand-name">Learn Anything</span>
        </div>
        <span className="admin-badge">Admin</span>
        <div className="admin-top-actions">
          <Link href="/" className="text-btn">
            Back to Sessions
          </Link>
          <form action={logoutAction}>
            <button type="submit" className="text-btn">
              Log Out
            </button>
          </form>
        </div>
      </header>

      <main className="admin-body">
        <div className="admin-head">
          <h1>Admin</h1>
          <p className="lede">Accounts and learning activity across the portal.</p>
        </div>

        <section className="stat-grid" aria-label="Overview">
          <div className="stat">
            <span className="eyebrow">Users</span>
            <span className="stat-value">{stats.users}</span>
          </div>
          <div className="stat">
            <span className="eyebrow">Admins</span>
            <span className="stat-value">{stats.admins}</span>
          </div>
          <div className="stat">
            <span className="eyebrow">Tutor Sessions</span>
            <span className="stat-value">{stats.sessions}</span>
          </div>
          <div className="stat">
            <span className="eyebrow">Messages</span>
            <span className="stat-value">{stats.messages}</span>
          </div>
        </section>

        <section className="admin-card" aria-labelledby="users-heading">
          <div className="admin-card-head">
            <h2 id="users-heading">Users</h2>
            <span className="caption">{users.length} total</span>
          </div>
          {users.length === 0 ? (
            <p className="empty">No accounts yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Sessions</th>
                    <th>Joined</th>
                    <th>Last Login</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>{u.name}</td>
                      <td>{u.email}</td>
                      <td>
                        <span className={`role-pill ${u.role === "admin" ? "is-admin" : ""}`}>
                          {u.role === "admin" ? "Admin" : "User"}
                        </span>
                      </td>
                      <td className="num">{u.sessions}</td>
                      <td>{fmt(u.createdAt)}</td>
                      <td>{fmt(u.lastLoginAt)}</td>
                      <td className="admin-actions">
                        {u.email === user.email ? (
                          <span className="caption">You</span>
                        ) : (
                          <>
                            <form action={setUserRole}>
                              <input type="hidden" name="email" value={u.email} />
                              <input
                                type="hidden"
                                name="role"
                                value={u.role === "admin" ? "user" : "admin"}
                              />
                              <button type="submit" className="text-btn">
                                {u.role === "admin" ? "Make User" : "Make Admin"}
                              </button>
                            </form>
                            <form action={deleteUser}>
                              <input type="hidden" name="email" value={u.email} />
                              <ConfirmButton
                                className="text-btn danger"
                                message={`Delete ${u.email} and all of their saved sessions? This cannot be undone.`}
                              >
                                Delete
                              </ConfirmButton>
                            </form>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="admin-card" aria-labelledby="recent-heading">
          <div className="admin-card-head">
            <h2 id="recent-heading">Recent Sessions</h2>
            <span className="caption">Latest 20</span>
          </div>
          {recent.length === 0 ? (
            <p className="empty">No tutoring sessions yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Topic</th>
                    <th>Learner</th>
                    <th>Phase</th>
                    <th>Mastery</th>
                    <th>Messages</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((r) => (
                    <tr key={`${r.learner}-${r.id}`}>
                      <td>{r.topic}</td>
                      <td>{r.learner}</td>
                      <td>
                        <span className="role-pill">{PHASE_LABEL[r.phase] ?? r.phase}</span>
                      </td>
                      <td className="num">{r.mastery}%</td>
                      <td className="num">{r.messages}</td>
                      <td>{fmt(r.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
