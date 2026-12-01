import { requirePerm } from "@/lib/admin/session";
import { teamList } from "@/lib/admin/data";
import { ROLE_HINT, ROLE_LABEL } from "@/lib/admin/roles";
import { AddMemberForm, MemberControls } from "../../forms";
import { Card, PageHeader, Pill, ago } from "../../ui";

export const metadata = { title: "فريق الأدمن" };

export default async function TeamPage() {
  const me = await requirePerm("team");
  const team = await teamList();
  return (
    <>
      <PageHeader
        title="فريق الأدمن"
        sub="مين يقدر يدخل اللوحة وبيعمل إيه. كل عضو لازم يفعّل التحقق بخطوتين."
      />
      <Card title="ضيف عضو">
        <AddMemberForm />
        <p className="mt-3 text-xs text-stone-500">
          بيتعمل باسورد مؤقت يظهر لك مرة واحدة. ابعته للعضو بطريقة آمنة، وأول ما
          يدخل هيغيّره ويفعّل التحقق بخطوتين.
        </p>
      </Card>

      <div className="mt-5 grid gap-3">
        {team.map((u) => (
          <Card key={u.id}>
            <div className="flex flex-wrap items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-stone-900 font-black text-white">
                {(u.name || u.email).slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {u.name || u.email.split("@")[0]}{" "}
                  <span className="font-normal text-stone-500" dir="ltr">
                    {u.email}
                  </span>
                </p>
                <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
                  <Pill className="bg-stone-900 text-white">
                    {ROLE_LABEL[u.role]}
                  </Pill>
                  {u.disabled && (
                    <Pill className="bg-red-100 text-red-800">موقوف</Pill>
                  )}
                  {u.totpEnabled ? (
                    <Pill className="bg-teal-100 text-teal-800">2FA مفعّل</Pill>
                  ) : (
                    <Pill className="bg-amber-100 text-amber-800">
                      2FA مش مفعّل
                    </Pill>
                  )}
                  {u.mustChangePassword && <Pill>باسورد مؤقت</Pill>}
                  <span className="text-stone-500">
                    آخر دخول {ago(u.lastLoginAt)} · {u.sessions} جهاز
                  </span>
                </p>
                <p className="mt-1 text-xs text-stone-400">
                  {ROLE_HINT[u.role]}
                </p>
              </div>
            </div>
            <div className="mt-3 border-t border-stone-100 pt-3">
              <MemberControls
                id={u.id}
                role={u.role}
                disabled={u.disabled}
                self={u.id === me.id}
              />
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
