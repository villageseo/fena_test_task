import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, type Customer } from "./api";

const storageKey = "fena.customerEmail";

type CustomerState = {
  customers: Customer[];
  customer: Customer | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => string | null;
  clear: () => void;
  refresh: () => Promise<void>;
};

const CustomerContext = createContext<CustomerState | null>(null);

export function CustomerProvider({ children }: { children: ReactNode }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [email, setEmail] = useState<string | null>(() => sessionStorage.getItem(storageKey));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const rows = await api.customers();
    setCustomers(rows);
    setEmail((current) => {
      const stored = current ?? sessionStorage.getItem(storageKey);
      if (stored && rows.some((row) => row.email === stored)) return stored;
      sessionStorage.removeItem(storageKey);
      return null;
    });
  }

  useEffect(() => {
    refresh()
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : "Could not load customers");
      })
      .finally(() => setLoading(false));
  }, []);

  function signIn(next: string, password: string): string | null {
    const emailAddress = next.trim();
    if (!customers.some((row) => row.email === emailAddress)) return "Choose a customer.";
    if (password.trim() === "") return "Enter a password.";
    sessionStorage.setItem(storageKey, emailAddress);
    setEmail(emailAddress);
    return null;
  }

  function clear() {
    sessionStorage.removeItem(storageKey);
    setEmail(null);
  }

  const customer = customers.find((row) => row.email === email) ?? null;

  return (
    <CustomerContext.Provider value={{ customers, customer, loading, error, signIn, clear, refresh }}>
      {children}
    </CustomerContext.Provider>
  );
}

export function useCustomer(): CustomerState {
  const value = useContext(CustomerContext);
  if (!value) throw new Error("CustomerProvider is missing");
  return value;
}
