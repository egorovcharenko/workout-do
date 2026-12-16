"use client";
import dynamic from "next/dynamic";
import AuthGate from "@/components/AuthGate";
import "./builder.css";
import AppNavigation from "@/components/AppNavigation";

const BuilderApp = dynamic(() => import("@/components/builder/BuilderApp"), { ssr: false });

export default function BuilderPage() {
  return (
    <AuthGate>
      <AppNavigation current="program" />
      <BuilderApp />
    </AuthGate>
  );
}
