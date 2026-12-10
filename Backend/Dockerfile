FROM python:3.12-slim

WORKDIR /srv

RUN addgroup --system app && adduser --system --ingroup app app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN chmod +x docker-entrypoint.sh && chown -R app:app /srv

USER app

EXPOSE 8000
ENTRYPOINT ["./docker-entrypoint.sh"]
