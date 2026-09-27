# @industria/validation

Runtime schemas shared at transport and configuration boundaries. Domain invariants remain inside the
owning backend module and are not centralized here.

The MQTT v1 schemas strictly validate topic identities and payload shape/value/unit compatibility.
They validate data, not publisher authorization or tenant ownership.
