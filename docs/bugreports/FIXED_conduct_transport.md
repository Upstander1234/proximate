# conduct and transport bug triage (reviewed)

Fixed with tests: buyIllegal charged before the arrest roll and allowed negative money; fare evasion log hardcoded $75; unavailable bus still
reported hours and fare; volunteer job counted as a paid job when no predicate was passed (callers always pass one); unaffordable event parking
left the car available.
Not bugs: randomTestDue is called once per week at the Sunday rollover, so its 4 percent is already weekly; the state EMS board counts positive
tests at any employer, so no employer filter; shoplift's flat fine and buyIllegal's `where` are by design.
