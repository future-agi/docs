# Bedrock Runtime for Go example

The complete program for the [Bedrock Runtime for Go guide](https://docs.futureagi.com/docs/integrations/traceai/go/bedrock): one `Converse` call and one `ConverseStream` call made with the AWS SDK for Go v2 Bedrock Runtime client and traced with `github.com/future-agi/traceAI/go/bedrock` v0.1.1.

## Run it

Needs Go 1.26 or later, a Future AGI key pair, AWS credentials from the standard credential chain, and access to a Bedrock model or inference profile.

```bash
go mod init example.com/bedrock-go-example
go get github.com/future-agi/traceAI/go/bedrock@v0.1.1
go mod tidy

export FI_API_KEY="your-futureagi-api-key"
export FI_SECRET_KEY="your-futureagi-secret-key"
export AWS_REGION="us-east-1"
export BEDROCK_MODEL_ID="your-model-or-inference-profile-id"
go run .
```

`OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` sends the traces somewhere other than `https://api.futureagi.com/tracer/v1/traces`.

`main_test.go` runs the program against a local Bedrock Runtime stand-in and a local trace receiver; it needs no AWS or Future AGI account.
