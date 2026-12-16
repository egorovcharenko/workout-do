"use client";
import dynamic from "next/dynamic";
import AuthGate from "@/components/AuthGate";
import "./session.css";
import WorkoutLoading from "@/components/session/WorkoutLoading";
import "../workout-recap.css";

const SessionApp = dynamic(() => import("@/components/session/SessionApp"), { ssr: false, loading: WorkoutLoading });

export default function SessionPage() {
  return (
    <AuthGate fallback={<WorkoutLoading />}>
      <SessionApp />
    </AuthGate>
  );
}
