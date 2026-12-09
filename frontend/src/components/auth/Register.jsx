import React from "react";
import { Link } from "react-router-dom";
import { Check, Lock, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const Register = ({
  onLinkClick,
  formData,
  isLoading,
  showPasswordRequirements,
  passwordRequirements,
  passwordRequirementsConfig,
  isSubmitDisabled,
  handleChange,
  handleCheckboxChange,
  handleDealerCheckboxChange,
  handlePasswordFocus,
  handlePasswordBlur,
  handleSubmit,
  salesmen = [],
  invitedBy,
  invitedFromLink,
  handleInvitedByChange,
  handleRemoveInvite,
}) => {
  return (
    <form onSubmit={handleSubmit}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
        {/* First Name */}
        <div className="space-y-2 mb-2">
          <Label htmlFor="reg-firstname">First Name</Label>
          <Input
            id="reg-firstname"
            name="firstName"
            type="text"
            placeholder="John"
            autoComplete="given-name"
            value={formData.firstName}
            onChange={handleChange}
            required
          />
        </div>

        {/* Last Name */}
        <div className="space-y-2 mb-2">
          <Label htmlFor="reg-lastname">Last Name</Label>
          <Input
            id="reg-lastname"
            name="lastName"
            type="text"
            placeholder="Doe"
            autoComplete="family-name"
            value={formData.lastName}
            onChange={handleChange}
            required
          />
        </div>

        {/* Username */}
        <div className="space-y-2 mb-2">
          <Label htmlFor="reg-username">Username</Label>
          <Input
            id="reg-username"
            name="username"
            type="text"
            placeholder="johndoe"
            autoComplete="username"
            value={formData.username}
            onChange={handleChange}
            required
          />
        </div>

        {/* Contact Number */}
        <div className="space-y-2 mb-2">
          <Label htmlFor="reg-contact">Contact Number</Label>
          <Input
            id="reg-contact"
            name="contactNumber"
            type="tel"
            maxLength={14}
            placeholder="(555) 123-4567"
            autoComplete="tel"
            value={formData.contactNumber}
            onChange={handleChange}
            required
          />
        </div>
      </div>

      {/* Email Address */}
      <div className="space-y-2 mb-3">
        <Label htmlFor="reg-email">Email Address</Label>
        <Input
          id="reg-email"
          name="email"
          type="email"
          placeholder="john@example.com"
          autoComplete="email"
          value={formData.email}
          onChange={handleChange}
          required
        />
      </div>

      {/* Password */}
      <div className="space-y-2 mb-3 relative">
        <Label htmlFor="reg-password">Password</Label>
        <Input
          id="reg-password"
          name="password"
          type="password"
          placeholder="Create a password"
          autoComplete="new-password"
          value={formData.password}
          onChange={handleChange}
          onFocus={handlePasswordFocus}
          onBlur={handlePasswordBlur}
          required
        />
        {showPasswordRequirements && (
          <Card className="shadow-none gap-3">
            <CardHeader>
              <CardTitle>Password Requirements:</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm">
                {passwordRequirementsConfig.map((requirement) => (
                  <li key={requirement.key} className="flex items-center gap-2">
                    {passwordRequirements[requirement.key] ? (
                      <Check className="h-4 w-4 text-success" />
                    ) : (
                      <X className="h-4 w-4 text-destructive" />
                    )}
                    <span
                      className={
                        passwordRequirements[requirement.key]
                          ? "text-foreground"
                          : "text-destructive"
                      }
                    >
                      {requirement.label}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Confirm Password */}
      <div className="space-y-2 mb-2">
        <Label htmlFor="reg-confirm">Confirm Password</Label>
        <Input
          id="reg-confirm"
          name="confirmPassword"
          type="password"
          placeholder="Confirm your password"
          autoComplete="new-password"
          value={formData.confirmPassword}
          onChange={handleChange}
          required
        />
      </div>

      {/* Who invited you? (optional). Hidden until there are salesmen. */}
      {salesmen.length > 0 && (
        <div className="space-y-2 mt-3 mb-2">
          <Label htmlFor="reg-invited-by">
            Who invited you?{" "}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Select
            value={invitedBy || "none"}
            onValueChange={handleInvitedByChange}
            disabled={Boolean(invitedFromLink)}
          >
            <SelectTrigger id="reg-invited-by" className="w-full">
              <SelectValue placeholder="No one" />
              {invitedFromLink && (
                <Lock className="size-3.5 ml-auto text-muted-foreground" />
              )}
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No one</SelectItem>
              {salesmen.map((s) => (
                <SelectItem key={s._id} value={s._id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {invitedFromLink && (
            <p className="text-xs text-muted-foreground">
              From {invitedFromLink.name}'s invite link. Not right?{" "}
              <button
                type="button"
                onClick={handleRemoveInvite}
                className="underline font-medium text-foreground cursor-pointer"
              >
                Remove
              </button>
            </p>
          )}
        </div>
      )}

      {/* Apply as Dealer */}
      <div className="flex items-start gap-2 text-sm my-5 p-3 rounded-md border border-dashed">
        <Checkbox
          id="reg-dealer"
          checked={formData.applyAsDealer}
          onCheckedChange={handleDealerCheckboxChange}
        />
        <div>
          <Label htmlFor="reg-dealer" className="text-primary">
            Apply as a Dealer
          </Label>
          <p className="text-xs text-muted-foreground mt-2">
            Ready to become a dealer? Submit your application to get started!
            We’ll review it and keep you posted via email.
          </p>
        </div>
      </div>

      {/* Terms and Conditions */}
      <div className="flex items-start gap-2 text-sm my-5">
        <Checkbox
          id="reg-terms"
          name="agreeToTerms"
          checked={formData.agreeToTerms}
          onCheckedChange={handleCheckboxChange}
          className="mt-1"
          required
        />
        <p className="text-sm font-normal leading-relaxed">
          By proceeding, you acknowledge that you have read, understood, and
          agree to our{" "}
          <Link
            to="/terms-of-use"
            onClick={onLinkClick}
            className="dark:text-accent underline font-medium"
          >
            Terms of Use
          </Link>{" "}
          and{" "}
          <Link
            to="/privacy-policy"
            onClick={onLinkClick}
            className="dark:text-accent underline font-medium"
          >
            Privacy Policy
          </Link>{" "}
        </p>
      </div>

      {/* Register Button */}
      <Button
        type="submit"
        variant="accent"
        className="w-full"
        disabled={isSubmitDisabled}
      >
        {isLoading ? "Creating account..." : "Create Account"}
      </Button>
    </form>
  );
};

export default Register;
