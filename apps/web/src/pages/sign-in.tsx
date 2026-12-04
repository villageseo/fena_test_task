import { useState, type FormEvent } from "react";
import { useCustomer } from "../customer";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { FieldRoot, Label } from "../components/ui/label";
import { Skeleton } from "../components/ui/skeleton";

export function SignInCard() {
  const { customers, loading, error, signIn } = useCustomer();
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  if (loading) {
    return (
      <Card>
        <Skeleton width="40%" />
      </Card>
    );
  }

  if (error) return <p className="error">{error}</p>;

  function submit(event: FormEvent) {
    event.preventDefault();
    setFormError(signIn(email ?? "", password));
  }

  return (
    <Card className="sign-in">
      <h2>Sign in</h2>
      <p className="muted">Choose your customer.</p>
      <form className="sign-in-form" onSubmit={submit}>
        <fieldset className="customer-choices">
          <legend>Customer</legend>
          <ul>
            {customers.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="customer-choice"
                  aria-pressed={email === row.email}
                  onClick={() => setEmail(row.email)}
                >
                  <span className="customer-choice-name">{row.name}</span>
                  <span className="muted">
                    {row.email} · {row.deliveryCountry} · {row.orderCurrency}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </fieldset>
        <FieldRoot>
          <Label>Password</Label>
          <Input
            type="password"
            value={password}
            autoComplete="current-password"
            onValueChange={setPassword}
          />
          <p className="field-hint">Any non-empty password.</p>
        </FieldRoot>
        {formError ? (
          <p className="error" role="alert">
            {formError}
          </p>
        ) : null}
        <Button type="submit">Sign in</Button>
      </form>
    </Card>
  );
}
